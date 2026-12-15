from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
F = "/workspace/fonts/"
ink = (17, 24, 39)
navy = (27, 42, 74)
navy_d = (17, 28, 51)
cream = (246, 242, 232)
gold = (214, 178, 94)
warn = (154, 91, 6)


def font(size, weight=700):
    return ImageFont.truetype(F + f"NotoSansKR-{weight}.ttf", size)


img = Image.new("RGB", (W, H), navy)
d = ImageDraw.Draw(img)

for y in range(H):
    t = y / H
    r = int(27 + (17 - 27) * t)
    g = int(42 + (28 - 42) * t)
    b = int(74 + (51 - 74) * t)
    d.line([(0, y), (W, y)], fill=(r, g, b))

# 왼쪽 텍스트
d.text((80, 118), "살까 말까, 위원회에 회부", font=font(34, 500), fill=gold)
d.text((76, 170), "소비 참견 위원회", font=font(96, 700), fill=(255, 255, 255))
d.text((80, 306), "필요도 · 가성비 · 예산 여력 · 후회 확률", font=font(34, 500), fill=(224, 230, 242))
d.text((80, 358), "네 항목으로 판결하는 구매 심의", font=font(34, 500), fill=(224, 230, 242))
d.text((80, 452), "구매 승인 · 24시간 보류 · 즉시 기각", font=font(40, 700), fill=(255, 255, 255))
d.text((80, 540), "spend-court.pages.dev", font=font(28, 500), fill=(168, 182, 208))

# 오른쪽 판결문 카드
x0, y0, x1, y1 = 792, 84, 1122, 586
d.rounded_rectangle([x0 + 8, y0 + 12, x1 + 8, y1 + 12], radius=24, fill=(11, 20, 38))
d.rounded_rectangle([x0, y0, x1, y1], radius=24, fill=cream)

d.text((x0 + 26, y0 + 22), "심의 판결문", font=font(28, 700), fill=navy)
d.text((x0 + 26, y0 + 58), "무선 이어폰", font=font(24, 500), fill=(90, 96, 112))
d.text((x0 + 26, y0 + 88), "189,000원", font=font(38, 700), fill=ink)

# 스탬프
sx0, sy0, sx1, sy1 = x0 + 42, y0 + 146, x1 - 42, y0 + 226
d.rounded_rectangle([sx0, sy0, sx1, sy1], radius=14, outline=warn, width=5, fill=(255, 246, 228))
tw = d.textlength("24시간 보류", font=font(36, 700))
d.text(((sx0 + sx1 - tw) / 2, sy0 + 25), "24시간 보류", font=font(36, 700), fill=warn)

rows = [("필요도", "72"), ("가성비", "64"), ("예산 여력", "88"), ("후회 확률", "38%")]
y = y0 + 250
for label, val in rows:
    d.text((x0 + 26, y), label, font=font(22, 500), fill=(90, 96, 112))
    bar_x0, bar_x1 = x0 + 120, x1 - 70
    d.rounded_rectangle([bar_x0, y + 10, bar_x1, y + 22], radius=6, fill=(226, 218, 198))
    frac = int(val.replace("%", "")) / 100
    d.rounded_rectangle([bar_x0, y + 10, bar_x0 + max(12, int((bar_x1 - bar_x0) * frac)), y + 22], radius=6, fill=navy)
    vw = d.textlength(val, font=font(22, 700))
    d.text((x1 - 26 - vw, y), val, font=font(22, 700), fill=ink)
    y += 38

d.line([(x0 + 26, y + 14), (x1 - 26, y + 14)], fill=(203, 194, 172), width=2)
d.text((x0 + 26, y + 30), "총점", font=font(22, 500), fill=(90, 96, 112))
tw = d.textlength("68 / 100", font=font(30, 700))
d.text((x1 - 26 - tw, y + 26), "68 / 100", font=font(30, 700), fill=navy)

img.save("/workspace/apps/spend-court/og.png", "PNG", optimize=True)
print("saved", img.size)
