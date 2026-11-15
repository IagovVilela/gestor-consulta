from pathlib import Path

from PIL import Image

src = Path(r"backend/logo/Gemini_Generated_Image_wvdrq1wvdrq1wvdr (1).jpg")
img = Image.open(src).convert("RGB")
w, h = img.size
out = Path("frontend/public/brand")
out.mkdir(parents=True, exist_ok=True)

img.save(out / "gestor-consulta-brand.jpg", quality=92)

logo_box = (
    int(w * 0.045),
    int(h * 0.105),
    int(w * 0.445),
    int(h * 0.325),
)
logo = img.crop(logo_box)
logo.save(out / "gestor-consulta-logo.jpg", quality=95)

# Wider right edge to include full check badge
icon_box = (
    int(w * 0.048),
    int(h * 0.108),
    int(w * 0.168),
    int(h * 0.305),
)
icon = img.crop(icon_box)
side = max(icon.size)
square = Image.new("RGB", (side, side), (245, 247, 250))
ox = (side - icon.size[0]) // 2
oy = (side - icon.size[1]) // 2
square.paste(icon, (ox, oy))
square.save(out / "gestor-consulta-icon.jpg", quality=95)

logo_w = min(960, logo.width)
logo.resize(
    (logo_w, int(logo.height * logo_w / logo.width)),
    Image.Resampling.LANCZOS,
).save(out / "gestor-consulta-logo.png")
square.resize((256, 256), Image.Resampling.LANCZOS).save(out / "gestor-consulta-icon.png")

print("ok", logo_box, icon_box)
