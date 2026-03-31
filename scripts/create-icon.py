#!/usr/bin/env python3
"""Generate ClearMark app icon as PNG, then convert to .icns"""
import subprocess
import struct
import zlib
import os

SIZES = [16, 32, 64, 128, 256, 512, 1024]
ICON_DIR = os.path.join(os.path.dirname(__file__), "icon.iconset")
os.makedirs(ICON_DIR, exist_ok=True)


def create_png(width, height, pixels_func):
    """Create a PNG file from pixel data."""
    def make_chunk(chunk_type, data):
        chunk = chunk_type + data
        return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xFFFFFFFF)

    header = b"\x89PNG\r\n\x1a\n"
    ihdr = make_chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))

    raw = b""
    for y in range(height):
        raw += b"\x00"  # filter none
        for x in range(width):
            r, g, b, a = pixels_func(x, y, width, height)
            raw += struct.pack("BBBB", r, g, b, a)

    idat = make_chunk(b"IDAT", zlib.compress(raw, 9))
    iend = make_chunk(b"IEND", b"")
    return header + ihdr + idat + iend


def lerp(a, b, t):
    return int(a + (b - a) * t)


def icon_pixel(x, y, w, h):
    """Render ClearMark icon pixel."""
    cx, cy = w / 2, h / 2
    margin = w * 0.08
    radius = w * 0.18
    
    # Normalize coordinates
    nx = x / w
    ny = y / h
    
    # Background: rounded rectangle with gradient
    in_bounds = margin <= x < w - margin and margin <= y < h - margin
    
    # Check rounded corners
    corners = [
        (margin + radius, margin + radius),
        (w - margin - radius, margin + radius),
        (margin + radius, h - margin - radius),
        (w - margin - radius, h - margin - radius),
    ]
    
    in_rect = False
    if in_bounds:
        in_corner = False
        for corner_x, corner_y in corners:
            dx = abs(x - corner_x)
            dy = abs(y - corner_y)
            if (x < margin + radius or x > w - margin - radius) and \
               (y < margin + radius or y > h - margin - radius):
                dist = (dx * dx + dy * dy) ** 0.5
                if dist > radius:
                    in_corner = True
                    break
        in_rect = not in_corner
    
    if not in_rect:
        return (0, 0, 0, 0)
    
    # Gradient background: deep blue to teal
    t = ny
    r = lerp(25, 15, t)
    g = lerp(40, 80, t)
    b_val = lerp(80, 120, t)
    
    # Draw "M" shape for Markdown - stylized
    pen_w = w * 0.06
    letter_top = h * 0.28
    letter_bot = h * 0.72
    letter_left = w * 0.25
    letter_right = w * 0.75
    letter_mid = w * 0.5
    v_top = h * 0.45
    
    # Check if pixel is on the M strokes
    on_m = False
    
    # Left vertical stroke
    if abs(x - letter_left) < pen_w and letter_top <= y <= letter_bot:
        on_m = True
    # Right vertical stroke
    if abs(x - letter_right) < pen_w and letter_top <= y <= letter_bot:
        on_m = True
    # Left diagonal (top-left to center)
    if letter_top <= y <= v_top:
        progress = (y - letter_top) / (v_top - letter_top)
        expected_x = letter_left + progress * (letter_mid - letter_left)
        if abs(x - expected_x) < pen_w:
            on_m = True
    # Right diagonal (top-right to center)
    if letter_top <= y <= v_top:
        progress = (y - letter_top) / (v_top - letter_top)
        expected_x = letter_right - progress * (letter_right - letter_mid)
        if abs(x - expected_x) < pen_w:
            on_m = True
    
    # Cursor line (blinking cursor) - thin bright line
    cursor_x = w * 0.62
    cursor_top = h * 0.55
    cursor_bot = h * 0.78
    if abs(x - cursor_x) < pen_w * 0.4 and cursor_top <= y <= cursor_bot:
        # Bright accent color for cursor
        return (100, 220, 255, 255)
    
    # Small dots representing text lines
    dot_y_positions = [h * 0.58, h * 0.65, h * 0.72]
    dot_left = w * 0.30
    dot_right_positions = [w * 0.55, w * 0.50, w * 0.45]
    dot_h = pen_w * 0.5
    
    for i, dy in enumerate(dot_y_positions):
        if abs(y - dy) < dot_h and dot_left <= x <= dot_right_positions[i]:
            return (180, 220, 240, 120)
    
    if on_m:
        # White M with slight glow
        return (240, 250, 255, 240)
    
    return (r, g, b_val, 255)


for size in SIZES:
    png_data = create_png(size, size, icon_pixel)
    # Standard icon names
    fname = f"icon_{size}x{size}.png"
    with open(os.path.join(ICON_DIR, fname), "wb") as f:
        f.write(png_data)
    # @2x variants
    if size >= 32:
        half = size // 2
        fname2x = f"icon_{half}x{half}@2x.png"
        with open(os.path.join(ICON_DIR, fname2x), "wb") as f:
            f.write(png_data)

print(f"Generated icon PNGs in {ICON_DIR}")

# Convert to icns using iconutil
icns_path = os.path.join(os.path.dirname(__file__), "ClearMark.icns")
subprocess.run(["iconutil", "-c", "icns", ICON_DIR, "-o", icns_path], check=True)
print(f"Generated {icns_path}")
