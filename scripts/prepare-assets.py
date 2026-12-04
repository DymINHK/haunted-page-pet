#!/usr/bin/env python3
"""
Process raw generated pet sprites and gallery covers into production WebP assets.
- Pet sprites: convert uniform studio backdrop into genuine RGBA alpha transparency
  via border-seeded BFS flood-fill + soft edge feathering + color decontamination,
  trim transparent bounds, and center inside a 320x320 square canvas.
- Gallery covers: center-crop to exact 3:4 portrait aspect ratio and resize to 600x800.
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
from PIL import Image


def is_already_transparent(img: Image.Image) -> bool:
    if img.mode != "RGBA":
        return False
    w, h = img.size
    alpha = img.getchannel("A")
    corners = [
        alpha.getpixel((0, 0)),
        alpha.getpixel((w - 1, 0)),
        alpha.getpixel((0, h - 1)),
        alpha.getpixel((w - 1, h - 1)),
    ]
    return all(c < 16 for c in corners)


def estimate_border_bg(rgba: Image.Image) -> tuple[float, float, float]:
    w, h = rgba.size
    px = rgba.load()
    samples: list[tuple[int, int, int]] = []
    step_x = max(1, w // 32)
    step_y = max(1, h // 32)
    for x in range(0, w, step_x):
        r, g, b, _ = px[x, 0]
        samples.append((r, g, b))
        r, g, b, _ = px[x, h - 1]
        samples.append((r, g, b))
    for y in range(0, h, step_y):
        r, g, b, _ = px[0, y]
        samples.append((r, g, b))
        r, g, b, _ = px[w - 1, y]
        samples.append((r, g, b))

    rs = sorted(s[0] for s in samples)
    gs = sorted(s[1] for s in samples)
    bs = sorted(s[2] for s in samples)
    mid = len(samples) // 2
    return float(rs[mid]), float(gs[mid]), float(bs[mid])


def color_dist_sq(c1: tuple[int, int, int], c2: tuple[float, float, float]) -> float:
    dr = c1[0] - c2[0]
    dg = c1[1] - c2[1]
    db = c1[2] - c2[2]
    return dr * dr + dg * dg + db * db


def remove_uniform_bg_floodfill(img: Image.Image, hard_tol: float = 28.0, soft_tol: float = 52.0) -> Image.Image:
    rgba = img.convert("RGBA")
    if is_already_transparent(rgba):
        return rgba

    w, h = rgba.size
    bg = estimate_border_bg(rgba)
    px = rgba.load()

    hard_sq = hard_tol * hard_tol
    soft_sq = soft_tol * soft_tol

    visited = bytearray(w * h)
    bg_mask = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, _ = px[x, y]
        if color_dist_sq((r, g, b), bg) <= soft_sq:
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        cidx = cy * w + cx
        bg_mask[cidx] = 1
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    r, g, b, _ = px[nx, ny]
                    if color_dist_sq((r, g, b), bg) <= soft_sq:
                        visited[nidx] = 1
                        q.append((nx, ny))

    # Apply smooth alpha transition & mild color decontamination along background boundary
    for y in range(h):
        for x in range(w):
            idx = y * w + x
            r, g, b, a = px[x, y]
            if bg_mask[idx]:
                d_sq = color_dist_sq((r, g, b), bg)
                if d_sq <= hard_sq:
                    px[x, y] = (0, 0, 0, 0)
                else:
                    t = (d_sq ** 0.5 - hard_tol) / max(1.0, (soft_tol - hard_tol))
                    t = min(1.0, max(0.0, t))
                    new_a = int(round(a * (t * t) * 0.45))
                    if new_a < 8:
                        px[x, y] = (0, 0, 0, 0)
                    else:
                        px[x, y] = (r, g, b, new_a)
            else:
                # Soften 1px fringe bordering transparent region
                touches_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and bg_mask[ny * w + nx]:
                        touches_bg = True
                        break
                if touches_bg:
                    d = color_dist_sq((r, g, b), bg) ** 0.5
                    if d < soft_tol * 1.15:
                        alpha_scale = min(1.0, max(0.25, (d - hard_tol * 0.6) / (soft_tol * 0.8)))
                        # Decontaminate white/light background bleed
                        inv = max(0.2, alpha_scale)
                        nr = int(min(255, max(0, round((r - bg[0] * (1.0 - inv)) / inv))))
                        ng = int(min(255, max(0, round((g - bg[1] * (1.0 - inv)) / inv))))
                        nb = int(min(255, max(0, round((b - bg[2] * (1.0 - inv)) / inv))))
                        px[x, y] = (nr, ng, nb, int(round(a * alpha_scale)))

    return rgba


def process_pet_sprite(src_path: Path, dst_path: Path, size: int = 320, margin_ratio: float = 0.07) -> None:
    with Image.open(src_path) as raw:
        rgba = remove_uniform_bg_floodfill(raw)
        bbox = rgba.getbbox()
        if bbox is None:
            raise ValueError(f"Empty transparent output for {src_path}")
        cropped = rgba.crop(bbox)
        target_box = int(round(size * (1.0 - margin_ratio * 2)))
        scale = min(target_box / cropped.width, target_box / cropped.height)
        nw = max(1, int(round(cropped.width * scale)))
        nh = max(1, int(round(cropped.height * scale)))
        resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        ox = (size - nw) // 2
        oy = (size - nh) // 2
        canvas.paste(resized, (ox, oy), resized)
        dst_path.parent.mkdir(parents=True, exist_ok=True)
        canvas.save(dst_path, format="WEBP", quality=92, method=6)


def process_gallery_cover(src_path: Path, dst_path: Path, width: int = 600, height: int = 800) -> None:
    target_ratio = width / height
    with Image.open(src_path) as raw:
        rgb = raw.convert("RGB")
        src_ratio = rgb.width / rgb.height
        if src_ratio > target_ratio:
            new_w = int(round(rgb.height * target_ratio))
            left = (rgb.width - new_w) // 2
            cropped = rgb.crop((left, 0, left + new_w, rgb.height))
        else:
            new_h = int(round(rgb.width / target_ratio))
            top = (rgb.height - new_h) // 2
            cropped = rgb.crop((0, top, rgb.width, top + new_h))
        resized = cropped.resize((width, height), Image.Resampling.LANCZOS)
        dst_path.parent.mkdir(parents=True, exist_ok=True)
        resized.save(dst_path, format="WEBP", quality=88, method=6)


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare pet and gallery WebP assets.")
    parser.add_argument("--kind", choices=["pet", "gallery"], required=True)
    parser.add_argument("--src", required=True)
    parser.add_argument("--dst", required=True)
    args = parser.parse_args()
    if args.kind == "pet":
        process_pet_sprite(Path(args.src), Path(args.dst))
    else:
        process_gallery_cover(Path(args.src), Path(args.dst))


if __name__ == "__main__":
    main()
