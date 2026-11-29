from PIL import Image, ImageDraw, ImageFont
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'icons')
os.makedirs(OUT, exist_ok=True)

INDIGO = (79, 70, 229)
INDIGO_DARK = (67, 56, 202)
INDIGO_LIGHT = (99, 102, 241)


def gradient(size, top, bottom):
    img = Image.new('RGB', (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        # diagonal-ish vertical gradient
        r = int(top[0] + (bottom[0] - top[0]) * t)
        g = int(top[1] + (bottom[1] - top[1]) * t)
        b = int(top[2] + (bottom[2] - top[2]) * t)
        for x in range(size):
            px[x, y] = (r, g, b)
    return img


def rounded_mask(size, radius):
    m = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def draw_icon(size=512, padding=0.0):
    """인디고 그라데이션 바탕 + 흰 병원 십자 + 심전도 라인."""
    img = gradient(size, INDIGO_LIGHT, INDIGO_DARK).convert('RGBA')
    mask = rounded_mask(size, int(size * 0.225))
    if padding > 0:
        # maskable: 안전 영역 확보를 위해 배경을 채우고 심볼을 축소
        bg = Image.new('RGBA', (size, size), INDIGO_DARK + (255,))
        bg.paste(img, (0, 0), mask)
        img = bg
        mask = rounded_mask(size, 0)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.paste(img, (0, 0), mask)

    d = ImageDraw.Draw(canvas)
    s = size * (1 - padding * 2)
    ox = size * padding
    white = (255, 255, 255, 255)

    # 십자 (둥근 막대 두 개)
    cx, cy = ox + s * 0.5, ox + s * 0.43
    arm_w = s * 0.155
    cross_len = s * 0.44
    r = arm_w / 2
    d.rounded_rectangle([cx - arm_w / 2, cy - cross_len / 2, cx + arm_w / 2, cy + cross_len / 2], radius=r, fill=white)
    d.rounded_rectangle([cx - cross_len / 2, cy - arm_w / 2, cx + cross_len / 2, cy + arm_w / 2], radius=r, fill=white)

    # 심전도 라인
    y = ox + s * 0.755
    pts = [
        (ox + s * 0.16, y),
        (ox + s * 0.31, y),
        (ox + s * 0.36, y - s * 0.055),
        (ox + s * 0.43, y + s * 0.06),
        (ox + s * 0.50, y - s * 0.105),
        (ox + s * 0.57, y + s * 0.045),
        (ox + s * 0.63, y),
        (ox + s * 0.84, y),
    ]
    d.line(pts, fill=(255, 255, 255, 235), width=max(3, int(s * 0.028)), joint='curve')
    for p in (pts[0], pts[-1]):
        d.ellipse([p[0] - s * 0.014, p[1] - s * 0.014, p[0] + s * 0.014, p[1] + s * 0.014], fill=white)

    return canvas


for size, name in [(512, 'icon-512.png'), (192, 'icon-192.png'), (180, 'icon-180.png')]:
    draw_icon(size).convert('RGB').save(os.path.join(OUT, name), optimize=True)

draw_icon(512, padding=0.09).convert('RGB').save(os.path.join(OUT, 'icon-maskable-512.png'), optimize=True)

svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="병원경영스터디">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#6366F1"/>
      <stop offset="1" stop-color="#4338CA"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#g)"/>
  <rect x="197" y="118" width="118" height="220" rx="24" fill="#fff"/>
  <rect x="146" y="169" width="220" height="118" rx="24" fill="#fff"/>
  <path d="M82 386h77l26-28 36 31 36-54 36 23 28-8h110" fill="none" stroke="#fff" stroke-opacity=".92" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
'''
with open(os.path.join(OUT, 'icon.svg'), 'w', encoding='utf-8') as f:
    f.write(svg)

print('icons:', sorted(os.listdir(OUT)))
