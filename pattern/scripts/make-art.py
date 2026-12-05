"""Gemini로 만든 그림(흰 배경 jpg)을 앱용 webp로 바꾼다.

사용법: python3 pattern/scripts/make-art.py <원본 폴더>
결과: public/pattern/art/<이름>.webp

- 인물·몬스터(pe-hero*, pe-face-*, pe-npc-*, pe-mon-*): 가장자리에서부터 '거의 흰색'만 따라 채워 투명하게 만든다.
  굵은 외곽선에서 채우기가 멈추므로 눈의 흰자처럼 안쪽의 흰색은 남는다. 그다음 여백을 자른다.
- 배경(pe-bg-*): 투명 처리 없이 크기만 줄인다.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[2] / 'public' / 'pattern' / 'art'
MARK = (255, 0, 255)
THRESH = 38  # 흰색과의 허용 차이


def cutout(im: Image.Image) -> Image.Image:
    rgb = im.convert('RGB')
    w, h = rgb.size
    work = rgb.copy()
    px = work.load()
    step = 16
    seeds = [(x, y) for x in range(0, w, step) for y in (0, h - 1)] + [(x, y) for y in range(0, h, step) for x in (0, w - 1)]
    for s in seeds:
        r, g, b = px[s]
        if min(r, g, b) > 225 and px[s] != MARK:
            ImageDraw.floodfill(work, s, MARK, thresh=THRESH)
    mask = Image.new('L', (w, h), 255)
    mp = mask.load()
    for y in range(h):
        for x in range(w):
            if px[x, y] == MARK:
                mp[x, y] = 0
    # 흰 테두리 번짐 제거: 1px 안쪽으로 줄이고 살짝 부드럽게
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = rgb.convert('RGBA')
    out.putalpha(mask)
    bbox = mask.point(lambda v: 255 if v > 24 else 0).getbbox()
    pad = 6
    if bbox:
        bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad))
        out = out.crop(bbox)
    return out


def main(src: Path):
    OUT.mkdir(parents=True, exist_ok=True)
    for f in sorted(src.glob('p[ei]-*.jpg')):
        name = f.stem
        if name.endswith('-test1'):
            continue
        im = Image.open(f)
        if name.startswith('pe-bg-'):
            im = im.convert('RGB')
            im.thumbnail((720, 1400), Image.LANCZOS)
            im.save(OUT / f'{name}.webp', 'WEBP', quality=78, method=6)
        else:
            cut = cutout(im)
            size = 160 if name.startswith('pi-') else 360 if name.startswith('pe-face-') else 640  # pi-: 작은 아이콘
            cut.thumbnail((size, size), Image.LANCZOS)
            cut.save(OUT / f'{name}.webp', 'WEBP', quality=86, method=6)
        print(name, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
