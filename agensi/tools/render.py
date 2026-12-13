#!/usr/bin/env python3
"""Renders the Agensi listing images for Swap Safety Check.

Everything is drawn from the real data in agensi/demo/*.txt (produced by
agensi/tools/sample-run.mjs running the actual audit code), so the screenshots
show what the skill really outputs.

Writes to agensi/listing/:
  logo-512.png        512x512 skill logo
  screenshot-1-terminal.png   terminal report, BLOCK case
  screenshot-2-checks.png     the check-by-check verdict table
  screenshot-3-mcp.png        MCP tool call + JSON response

Requires Pillow. Usage: python3 agensi/tools/render.py
"""
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "demo"
OUT = ROOT / "listing"
OUT.mkdir(exist_ok=True)

FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")
MONO = FONT_DIR / "DejaVuSansMono.ttf"
MONO_B = FONT_DIR / "DejaVuSansMono-Bold.ttf"
SANS = FONT_DIR / "DejaVuSans.ttf"
SANS_B = FONT_DIR / "DejaVuSans-Bold.ttf"

BG = (11, 15, 20)
CARD = (18, 24, 33)
LINE = (31, 42, 55)
TEXT = (230, 237, 243)
MUTE = (139, 152, 165)
OK = (63, 185, 80)
WARN = (210, 153, 34)
BAD = (248, 81, 73)
ACC = (88, 166, 255)
INFO = (61, 75, 92)


def font(path, size):
    return ImageFont.truetype(str(path), size)



def crop_bottom(img, bg=BG, pad=40):
    """Crop to the last row with content, plus a little breathing room."""
    w, h = img.size
    px = img.load()
    last = h - 1
    for yy in range(h - 1, 0, -1):
        if any(px[x, yy] != bg for x in range(0, w, 5)):
            last = yy
            break
    return img.crop((0, 0, w, min(h, last + pad)))


def logo():
    """Shield + checkmark, matching the mark used in the web demo (public/index.html)."""
    S = 1024  # draw large, downsample for smooth edges
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Rounded-square dark plate so the logo reads on light and dark cards.
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=BG)
    cx, w = S / 2, S * 0.30
    top, bot = S * 0.15, S * 0.87
    pts = [(cx - w, top), (cx, top - S * 0.055), (cx + w, top),
           (cx + w, S * 0.50), (cx, bot), (cx - w, S * 0.50)]
    d.polygon(pts, fill=CARD, outline=ACC, width=int(S * 0.022))
    d.line([(cx - w * 0.52, S * 0.50), (cx - w * 0.10, S * 0.62), (cx + w * 0.62, S * 0.36)],
           fill=OK, width=int(S * 0.055), joint="curve")
    img = img.resize((512, 512), Image.LANCZOS)
    img.save(OUT / "logo-512.png")
    print("logo-512.png")


def wrapped(draw, text, fnt, max_w):
    words, lines, cur = text.split(" "), [], ""
    for wd in words:
        t = f"{cur} {wd}".strip()
        if draw.textlength(t, font=fnt) <= max_w:
            cur = t
        else:
            lines.append(cur)
            cur = wd
    if cur:
        lines.append(cur)
    return lines


def parse_demo(name):
    return (DEMO / name).read_text().splitlines()


def terminal_panel(img, d, x, y, w, dpi, title, lines, max_lines=None):
    """Chrome + monospace body. Returns the y after the panel."""
    f_body = font(MONO, int(15 * dpi))
    f_bold = font(MONO_B, int(15 * dpi))
    lh = int(23 * dpi)
    pad = int(18 * dpi)

    shown = lines if max_lines is None else lines[:max_lines]
    # wrap long evidence URLs
    rendered = []  # (text, colour, indent)
    inner = w - pad * 2
    for raw in shown:
        colour, text = TEXT, raw
        if raw.startswith("$ "):
            colour = MUTE
        elif re.match(r"^\s*[✔▲✖ℹ–]\s", raw):
            if "✔" in raw:
                colour = TEXT
            elif "▲" in raw:
                colour = WARN
            elif "✖" in raw:
                colour = BAD
            else:
                colour = MUTE
        elif raw.startswith("ALLOW"):
            colour = OK
        elif raw.startswith("WARN"):
            colour = WARN
        elif raw.startswith("BLOCK"):
            colour = BAD
        elif raw.strip().startswith("↳"):
            colour = MUTE
        elif raw.startswith("CoinGecko mode"):
            colour = MUTE
        indent = len(text) - len(text.lstrip())
        body = text.strip()
        # Collapse long URLs in the middle: a wrapped URL is unreadable on a
        # listing card and the full value is in the JSON anyway.
        if "https://" in body and len(body) > 92 and not body.startswith("CoinGecko mode"):
            body = body[:54] + "…" + body[-30:]
        chunks = wrapped(d, body, f_body, inner - int(indent * 8 * dpi))
        for i, c in enumerate(chunks):
            rendered.append(((" " * (indent if i == 0 else indent + 3)) + c, colour))

    h = int(52 * dpi) + pad + len(rendered) * lh + pad
    d.rounded_rectangle([x, y, x + w, y + h], radius=int(12 * dpi), fill=CARD, outline=LINE, width=max(1, int(dpi)))
    # title bar with three dots
    for i, c in enumerate([(248, 81, 73), (210, 153, 34), (63, 185, 80)]):
        r = int(5 * dpi)
        d.ellipse([x + pad + i * int(18 * dpi), y + int(20 * dpi) - r,
                   x + pad + i * int(18 * dpi) + 2 * r, y + int(20 * dpi) + r], fill=c)
    d.text((x + pad + int(70 * dpi), y + int(13 * dpi)), title, font=f_bold, fill=MUTE)
    d.line([x, y + int(38 * dpi), x + w, y + int(38 * dpi)], fill=LINE, width=max(1, int(dpi)))

    ty = y + int(52 * dpi)
    for text, colour in rendered:
        text = text.replace("ℹ", "i").replace("–", "-")
        d.text((x + pad, ty), text, font=f_body, fill=colour)
        ty += lh
    return y + h + int(22 * dpi)


def header(img, d, w, dpi, title, sub):
    # reuse the logo mark, scaled
    mark = Image.open(OUT / "logo-512.png").resize((int(46 * dpi), int(46 * dpi)), Image.LANCZOS)
    img.paste(mark, (int(40 * dpi), int(30 * dpi)), mark)
    d.text((int(100 * dpi), int(32 * dpi)), title, font=font(SANS_B, int(27 * dpi)), fill=TEXT)
    d.text((int(100 * dpi), int(64 * dpi)), sub, font=font(SANS, int(15 * dpi)), fill=MUTE)
    return int(104 * dpi)


def shot_terminal():
    dpi = 2
    W = int(980 * dpi)
    img = Image.new("RGB", (W, int(1100 * dpi)), BG)
    d = ImageDraw.Draw(img)
    y = header(img, d, W, dpi, "Trade Guard  ·  swap-safety-check",
               "Audit a Solana swap before it is signed")

    lines = parse_demo("block.txt")
    y = terminal_panel(img, d, int(40 * dpi), y, W - int(80 * dpi), dpi,
                       "trade-guard check SOL BONK 50", lines)
    foot = font(SANS, int(14 * dpi))
    d.text((int(40 * dpi), y), "Exit code 2: the caller refuses to sign. Price and onchain data by CoinGecko.",
           font=foot, fill=MUTE)
    y += int(40 * dpi)
    img = img.crop((0, 0, W, y))
    img.save(OUT / "screenshot-1-terminal.png")
    print("screenshot-1-terminal.png")


def checks_table():
    """Pull the check titles/statuses straight out of the demo text."""
    dpi = 2
    S = lambda v: int(v * dpi)  # noqa: E731  scale helper
    groups = [("block.txt", "SOL \u2192 BONK, 50 SOL \u00b7 BLOCK"),
              ("warn.txt", "SOL \u2192 BONK, 0.5 SOL \u00b7 WARN"),
              ("allow.txt", "SOL \u2192 USDC, 1 SOL \u00b7 ALLOW")]

    parsed = []
    for fname, label in groups:
        rows = []
        for line in parse_demo(fname):
            m = re.match(r"^\s*([\u2714\u25b2\u2716\u2139\u2013])\s+(?:\[(\w+)\]\s+)?(.+)$", line)
            if not m:
                continue
            mark, token, title = m.group(1), m.group(2) or "", m.group(3).strip()
            if title.startswith(("You pay", "Quoted", "Route", "CoinGecko", "Supply",
                                 "Expected", "Every", "Price and")):
                continue
            rows.append((mark, token, title))
        parsed.append((label, rows))

    f = font(MONO, S(14))
    fb = font(MONO_B, S(13))
    W = S(1000)
    x_lab, x_stat, x_dot, x_chk = S(40), S(40), S(158), S(186)
    rh = S(34)
    group_pad = S(46)

    n_rows = sum(len(r) for _, r in parsed)
    # Generous canvas: everything is drawn first, then cropped to measured content.
    H = S(104) + S(26) + n_rows * rh + len(parsed) * S(150) + S(320)
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    y = header(img, d, W, dpi, "Every check carries a status and a reason",
               "Real output from the audit. Three trades, same policy, three verdicts.")

    d.text((x_stat, y), "STATUS", font=fb, fill=MUTE)
    d.text((x_chk, y), "CHECK", font=fb, fill=MUTE)
    y += S(26)
    d.line([S(40), y, W - S(40), y], fill=LINE, width=max(1, dpi))

    colours = {"\u2714": OK, "\u25b2": WARN, "\u2716": BAD, "\u2139": INFO, "\u2013": INFO}
    names = {"\u2714": "pass", "\u25b2": "warn", "\u2716": "block", "\u2139": "info", "\u2013": "n/a"}

    for label, rows in parsed:
        y += S(24)
        d.text((x_lab, y), label, font=fb, fill=ACC)
        y += S(28)
        for mark, token, title in rows:
            c = colours[mark]
            d.text((x_stat, y + S(3)), names[mark], font=f, fill=c)
            d.ellipse([x_dot - S(9), y + S(9), x_dot - S(1), y + S(17)], fill=c)
            t = f"[{token}] {title}" if token else title
            d.text((x_chk, y + S(3)), t, font=f, fill=TEXT)
            y += rh
        y += S(8)
        d.line([S(40), y, W - S(40), y], fill=LINE, width=max(1, dpi))

    y += S(34)
    note = "Price and onchain data by CoinGecko.  Thresholds are policy, not opinion: every one is configurable."
    fnote = font(SANS, S(14))
    d.text((S(40), y), note, font=fnote, fill=MUTE)
    y = d.textbbox((S(40), y), note, font=fnote)[3] + S(26)
    img.crop((0, 0, W, y)).save(OUT / "screenshot-2-checks.png")
    print(f"screenshot-2-checks.png ({n_rows} rows)")


def shot_mcp():
    """Rendered from the real report object in demo/block.json.

    Only field selection and the truncation ellipsis are done here; no value is
    retyped, so the JSON matches the terminal report exactly.
    """
    import json
    dpi = 2
    W = int(980 * dpi)
    r = json.loads((DEMO / "block.json").read_text())

    def leg(d):
        return {k: d[k] for k in ("symbol", "amount", "quoted", "minimum", "usd") if k in d}

    subset = {
        "verdict": r["verdict"],
        "summary": r["summary"],
        "trade": {
            "from": leg(r["trade"]["from"]),
            "to": leg(r["trade"]["to"]),
            "slippageBps": r["trade"]["slippageBps"],
        },
        "checks": [
            {k: c[k] for k in ("id", "status", "title", "evidence")}
            for c in r["checks"] if c["status"] in ("block", "warn")
        ],
        "meta": {
            "coingeckoMode": r["meta"]["coingeckoMode"],
            "dataAttribution": r["meta"]["dataAttribution"],
        },
    }
    lines = json.dumps(subset, indent=2).splitlines()
    # Show that the array was truncated, after the last check object.
    close = max(i for i, ln in enumerate(lines) if ln.strip() == "],")
    lines.insert(close, "    ...")

    tool = ['check_swap {', '  "from": "SOL",', '  "to": "BONK",', '  "amount": 50,',
            '  "slippageBps": 50', '}']

    img = Image.new("RGB", (W, int(2200 * dpi)), BG)
    d = ImageDraw.Draw(img)
    y = header(img, d, W, dpi, "Works as an MCP tool",
               "Same audit, called by the agent before it signs anything")
    y = terminal_panel(img, d, int(40 * dpi), y, W - int(80 * dpi), dpi,
                       "agent \u2192 check_swap", tool)
    y = terminal_panel(img, d, int(40 * dpi), y, W - int(80 * dpi), dpi,
                       "\u2190 report (JSON)", lines)
    crop_bottom(img).save(OUT / "screenshot-3-mcp.png")
    print("screenshot-3-mcp.png")


def shot_keyless():
    """The free-tier run: no API key, and what it says it could not check."""
    dpi = 2
    W = int(980 * dpi)
    img = Image.new("RGB", (W, int(1200 * dpi)), BG)
    d = ImageDraw.Draw(img)
    y = header(img, d, W, dpi, "Works with no API key",
               "Free tier: chain checks and prices run; anything unverified says so")
    y = terminal_panel(img, d, int(40 * dpi), y, W - int(80 * dpi), dpi,
                       "trade-guard check SOL BONK 0.5  (no key)", parse_demo("keyless.txt"))
    crop_bottom(img).save(OUT / "screenshot-4-free-tier.png")
    print("screenshot-4-free-tier.png")


if __name__ == "__main__":
    logo()
    shot_terminal()
    checks_table()
    shot_mcp()
    shot_keyless()
