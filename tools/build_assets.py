"""
S-Studio asset builder.

Extracts block and item textures from a Minecraft resource pack (.zip) into
assets/pack/ and writes assets/manifest.json, which the studios load at start.

Usage:
    python tools/build_assets.py path/to/resourcepack.zip

The extracted textures are NOT part of the repository (see .gitignore):
Minecraft textures belong to Mojang, so every user builds them locally.
"""
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "pack"
CATEGORIES = ("block", "item")


def main() -> int:
    if len(sys.argv) < 2:
        candidates = sorted(ROOT.parent.glob("*.zip")) + sorted(ROOT.glob("*.zip"))
        if not candidates:
            print("Usage: python tools/build_assets.py <resourcepack.zip>")
            return 1
        src = candidates[0]
    else:
        src = Path(sys.argv[1])

    print(f"Reading {src}")
    manifest = {"name": src.stem, "description": "", "block": [], "item": [], "animated": {}}

    with zipfile.ZipFile(src) as z:
        names = z.namelist()
        prefix = ""
        for n in names:
            if n.endswith("pack.mcmeta"):
                prefix = n[: -len("pack.mcmeta")]
                break

        if prefix + "pack.mcmeta" in names:
            try:
                meta = json.loads(z.read(prefix + "pack.mcmeta").decode("utf-8-sig"))
                desc = meta.get("pack", {}).get("description", "")
                manifest["description"] = desc if isinstance(desc, str) else json.dumps(desc)
            except (ValueError, UnicodeDecodeError):
                pass

        OUT.mkdir(parents=True, exist_ok=True)
        if prefix + "pack.png" in names:
            (OUT / "pack.png").write_bytes(z.read(prefix + "pack.png"))

        for n in names:
            rel = n[len(prefix):]
            for cat in CATEGORIES:
                folder = f"assets/minecraft/textures/{cat}/"
                if not rel.startswith(folder):
                    continue
                sub = rel[len(folder):]
                if "/" in sub or not (sub.endswith(".png") or sub.endswith(".png.mcmeta")):
                    continue
                target = OUT / cat / sub
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(z.read(n))
                if sub.endswith(".png"):
                    manifest[cat].append(sub[:-4])
                else:
                    key = f"{cat}/{sub[:-len('.png.mcmeta')]}"
                    try:
                        anim = json.loads(z.read(n).decode("utf-8-sig")).get("animation", {})
                        manifest["animated"][key] = anim.get("frametime", 1)
                    except (ValueError, UnicodeDecodeError):
                        manifest["animated"][key] = 1

    manifest["block"].sort()
    manifest["item"].sort()
    (ROOT / "assets" / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")
    print(f"Done: {len(manifest['block'])} block textures, {len(manifest['item'])} item textures")
    return 0


if __name__ == "__main__":
    sys.exit(main())
