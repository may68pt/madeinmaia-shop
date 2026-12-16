"""A Ponte (Every Day x Bad Samaritan) - builds the frozen art kit in public/ponte/art/.

The kit is a COPY of a few sprites from both projects, so that neither app ever reads the
other's files: if the game's packs or Every Day's sheets change, the raid panels keep working.
Run again on purpose (python3 scripts/ponte_art.py) when you want to refresh the copy.
"""
import json
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BS = os.path.join(ROOT, "public/badsamaritan/assets")
ED = os.path.join(ROOT, "public/everydaylife-app")
OUT = os.path.join(ROOT, "public/ponte/art")

pieces = []  # (key, frame_index, image, meta)


def pack_frames(pack, key, out_key, meta=None):
    d = json.load(open(os.path.join(BS, pack + ".json")))
    im = Image.open(os.path.join(BS, pack + ".png")).convert("RGBA")
    e = d[key]
    for i, f in enumerate(e["frames"]):
        pieces.append((out_key, i, im.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])),
                       dict(meta or {}, d=f.get("d", 100), px=e.get("px", 0), py=e.get("py", 0))))


# Bad Samaritan portraits (talk panels)
for k in json.load(open(os.path.join(BS, "pack3.json"))):
    if k.startswith("portrait_"):
        pack_frames("pack3", k, "p_" + k[len("portrait_"):])
for k in json.load(open(os.path.join(BS, "pack4.json"))):
    if k.startswith("portrait2_"):
        pack_frames("pack4", k, "p_" + k[len("portrait2_"):])
pack_frames("pack3", "smoke_puff", "smoke")

# Bad Samaritan body (idle + run) for the stage cameo
anim = json.load(open(os.path.join(BS, "bad_samaritan/animations.json")))
for name in ("idle", "run"):
    a = anim["animations"][name]
    im = Image.open(os.path.join(BS, "bad_samaritan", a["atlas"])).convert("RGBA")
    for i, f in enumerate(a["frames"]):
        c = im.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
        bb = c.getbbox() or (0, 0, 1, 1)
        pieces.append(("bs_" + name, i, c, {"d": f["durationMs"], "px": anim["pivot"]["x"], "py": anim["pivot"]["y"]}))

# Tissot sitting (Every Day sheet: 26x18 frames, row 1 = sentado)
t = Image.open(os.path.join(ED, "anim/c/tissot.png")).convert("RGBA")
pieces.append(("tissot", 0, t.crop((0, 18, 26, 36)), {"d": 1000}))

# The loot bag, drawn here (16x16)
bag = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
P = {"o": (26, 20, 32, 255), "b": (138, 92, 52, 255), "l": (186, 132, 76, 255), "r": (214, 64, 52, 255), "g": (255, 209, 102, 255)}
ROWS = [
    "......oooo......",
    ".....orrrro.....",
    "......orro......",
    ".....oobboo.....",
    "....obblllbo....",
    "...obbllllbbo...",
    "..obbllggllbbo..",
    "..obllgoogllbo..",
    ".obblllggllllbo.",
    ".obbllllllllbbo.",
    ".obbbllllllbbbo.",
    ".obbbbbbbbbbbbo.",
    "..obbbbbbbbbbo..",
    "...oobbbbbboo...",
    ".....oooooo.....",
    "................",
]
for y, row in enumerate(ROWS):
    for x, ch in enumerate(row):
        if ch in P:
            bag.putpixel((x, y), P[ch])
pieces.append(("bag", 0, bag, {"d": 1000}))

# Panel backgrounds 200x112 (night Maia, the hideout, the market, the river, the title)
for name, ox in (("maia", 0.0), ("subsolo", 0.35), ("market", 0.2), ("ribeira", 0.5), ("title_night", 0.3)):
    im = Image.open(os.path.join(BS, "bg2", name + ".png")).convert("RGBA")
    h = im.height
    w = round(h * 200 / 112)
    x0 = int((im.width - w) * ox)
    c = im.crop((x0, 0, x0 + w, h)).resize((200, 112), Image.NEAREST)
    pieces.append(("bg_" + name.replace("_night", ""), 0, c, {"d": 1000}))

# shelf pack
W = 1024
x = y = rowh = 0
placed = []
for key, i, im, meta in sorted(pieces, key=lambda p: -p[2].height):
    if x + im.width > W:
        x, y, rowh = 0, y + rowh + 1, 0
    placed.append((key, i, im, meta, x, y))
    x += im.width + 1
    rowh = max(rowh, im.height)
H = y + rowh
sheet = Image.new("RGBA", (W, H), (0, 0, 0, 0))
out = {}
for key, i, im, meta, px, py in placed:
    sheet.alpha_composite(im, (px, py))
    e = out.setdefault(key, {"px": meta.get("px", 0), "py": meta.get("py", 0), "frames": []})
    e["frames"].append((i, {"x": px, "y": py, "w": im.width, "h": im.height, "d": meta.get("d", 100)}))
for e in out.values():
    e["frames"] = [f for _, f in sorted(e["frames"], key=lambda t: t[0])]
os.makedirs(OUT, exist_ok=True)
sheet.save(os.path.join(OUT, "ponte.png"))
json.dump({"w": W, "h": H, "sprites": out}, open(os.path.join(OUT, "ponte.json"), "w"), separators=(",", ":"))
print("ponte art:", W, "x", H, len(out), "sprites")
