"""Make the small companions of each story poster. Needs Pillow; run it after adding or replacing a poster.

    python tools/posters.py

poster-thumb.webp (640 px wide) is used on the wall and in lists. poster-light.webp is a tiny blurred
copy that lights the room behind a story. The site still works without them, using the full poster.
"""
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

IMAGES = Path(__file__).resolve().parent.parent / 'site' / 'images'
for path in sorted(IMAGES.glob('*/poster*')):
    if path.stem.endswith(('-thumb', '-light')): continue
    image = Image.open(path).convert('RGB')
    image.resize((640, round(image.height * 640 / image.width)), Image.LANCZOS).save(path.with_name(path.stem + '-thumb.webp'), quality=82, method=6)
    light = image.resize((96, 144), Image.LANCZOS).filter(ImageFilter.GaussianBlur(7))
    ImageEnhance.Color(light).enhance(1.35).save(path.with_name(path.stem + '-light.webp'), quality=80)
    print(path.relative_to(IMAGES))
