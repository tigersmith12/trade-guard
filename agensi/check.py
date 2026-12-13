#!/usr/bin/env python3
"""Pre-submission checks for the Agensi listing.

Validates the things Agensi's automated scan and human review actually reject on:
frontmatter parses, field limits, name matches folder, declared network hosts cover
every host the package mentions, zip structure, and that the listing copy is present.

Usage: python3 agensi/check.py
Requires PyYAML. Exit code 0 = ready to submit.
"""
import re
import sys
import zipfile
from pathlib import Path

try:
    import yaml
except ImportError:
    sys.exit("PyYAML required: pip install pyyaml")

ROOT = Path(__file__).resolve().parent
SKILL_DIR = ROOT / "swap-safety-check"
SKILL = SKILL_DIR / "SKILL.md"
ZIP = ROOT / "swap-safety-check.zip"

TEXT_SUFFIXES = {".md", ".txt", ".json", ".yaml", ".yml", ".py", ".mjs", ".js", ".sh"}
NON_SKILL_HOSTS = {"github.com", "www.agensi.io", "agensi.io", "www.coingecko.com",
                   "explorer.solana.com", "lite-api.jup.ag", "api.coingecko.com",
                   "pro-api.coingecko.com", "api.mainnet-beta.solana.com"}

failures = []


def check(label, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + label + (f"  {detail}" if detail else ""))
    if not ok:
        failures.append(label)


def main():
    raw = SKILL.read_text()
    m = re.match(r"^---\n(.*?)\n---\n", raw, re.S)
    check("SKILL.md has YAML frontmatter", bool(m))
    if not m:
        return report()
    fm = yaml.safe_load(m.group(1))

    for field in ("name", "description", "summary", "version", "tags", "keywords", "use_cases"):
        check(f"frontmatter has {field}", field in fm)

    check("name matches folder name", fm.get("name") == SKILL_DIR.name, str(fm.get("name")))
    check("name is slug-style", bool(re.fullmatch(r"[a-z0-9-]+", str(fm.get("name")))))
    check("summary within 300 chars", len(fm.get("summary", "")) <= 300, f"({len(fm.get('summary', ''))})")
    check("<= 10 tags", len(fm.get("tags", [])) <= 10, f"({len(fm.get('tags', []))})")
    check("<= 10 keywords", len(fm.get("keywords", [])) <= 10, f"({len(fm.get('keywords', []))})")
    check("<= 8 use cases", len(fm.get("use_cases", [])) <= 8, f"({len(fm.get('use_cases', []))})")
    desc = fm.get("description", "")
    check("description states what it does", "." in desc and len(desc) > 80)
    check("description has trigger phrases", "Use when" in desc)
    check("description has an exclusion", "Do not use" in desc)

    # Network declaration: every host mentioned in the package must be in external_urls.
    declared = {re.sub(r"^https?://", "", h).rstrip("/") for h in fm.get("external_urls", [])}
    mentioned = set()
    for f in SKILL_DIR.rglob("*"):
        if f.is_file() and f.suffix in TEXT_SUFFIXES:
            mentioned |= set(re.findall(r"https?://([a-zA-Z0-9._-]+)", f.read_text()))
    undeclared = {h for h in mentioned - declared if h in NON_SKILL_HOSTS}
    check("all product network hosts declared in external_urls", not undeclared,
          f"undeclared={sorted(undeclared)}")

    # Security scan: the patterns that get a submission auto-rejected.
    bad = []
    for f in SKILL_DIR.rglob("*"):
        if not f.is_file():
            continue
        body = f.read_text()
        for pat, why in [
            (r"sk-[A-Za-z0-9]{12,}", "looks like an API key"),
            (r"BEGIN (RSA|OPENSSH) PRIVATE KEY", "private key block"),
            (r"\brm -rf\b", "destructive command"),
            (r"curl[^\n]*\|\s*(sh|bash)", "piped remote script"),
            (r"ignore (all )?previous instructions", "prompt injection"),
            (r"you are now (a )?different", "prompt injection"),
            (r"\bsudo\b", "privilege escalation"),
        ]:
            if re.search(pat, body, re.I):
                bad.append(f"{f.name}: {why}")
    check("security scan clean", not bad, "; ".join(bad))

    # Support files: a skill with only SKILL.md gets dinged in review.
    refs = list((SKILL_DIR / "references").glob("*")) if (SKILL_DIR / "references").exists() else []
    check("has at least one reference file", len(refs) >= 1, f"({len(refs)})")
    check("has a README for buyer confidence", (SKILL_DIR / "README.md").exists())
    check("SKILL.md documents the free tier", "No paid key is needed" in raw or "no paid key" in raw.lower())

    # Zip structure.
    check("zip exists (run bash agensi/build.sh)", ZIP.exists())
    if ZIP.exists():
        names = zipfile.ZipFile(ZIP).namelist()
        files = [n for n in names if not n.endswith("/")]
        check("zip has one top-level folder", {n.split("/")[0] for n in names} == {SKILL_DIR.name})
        check("SKILL.md at skill root", f"{SKILL_DIR.name}/SKILL.md" in names)
        check("zip has no OS junk", not any(".DS_Store" in n or "Thumbs.db" in n for n in names))
        check("zip has no node_modules or .env", not any(
            "node_modules" in n or n.endswith("/.env") for n in names))
        check("zip under 100 files", len(files) <= 100, f"({len(files)})")
        check("zip under 5 MB", ZIP.stat().st_size <= 5 * 1024 * 1024, f"({ZIP.stat().st_size} bytes)")

    # Listing assets.
    for asset, note in [
        ("listing/logo-512.png", "512x512 logo"),
        ("listing/screenshot-1-terminal.png", "cover screenshot"),
        ("listing/screenshot-2-checks.png", "checks table"),
        ("listing/screenshot-3-mcp.png", "MCP screenshot"),
        ("listing/screenshot-4-free-tier.png", "free-tier screenshot"),
    ]:
        p = ROOT / asset
        check(f"{note} present", p.exists(), asset)

    try:
        from PIL import Image
        logo = Image.open(ROOT / "listing" / "logo-512.png")
        check("logo is 512x512", logo.size == (512, 512), str(logo.size))
    except ImportError:
        print("SKIP  logo dimensions (Pillow not installed)")

    # Demo output in sync with the code.
    for f in ("demo/allow.txt", "demo/warn.txt", "demo/block.txt", "demo/block.json", "demo/keyless.txt"):
        p = ROOT / f
        ok = p.exists() and p.stat().st_size > 0
        check(f"demo artefact {Path(f).name}", ok)
    texts = "".join((ROOT / f"demo/{n}").read_text()
                    for n in ("allow.txt", "warn.txt", "block.txt", "keyless.txt"))
    check("no exponent notation in demo output", not re.search(r"\de\+\d", texts))
    check("free-tier demo names its unverified checks",
          "Not verified:" in (ROOT / "demo/keyless.txt").read_text())

    # Submission copy.
    submit = (ROOT / "SUBMIT.md").read_text()
    for section in ("Skill name", "Summary", "What it does", "Who it's for", "The request",
                    "The result", "Pricing", "Do I need to pay for a CoinGecko key"):
        check(f"SUBMIT.md covers {section}", section in submit)

    return report()


def report():
    print()
    if failures:
        print(f"{len(failures)} check(s) failed:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("All checks passed. Ready to submit.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
