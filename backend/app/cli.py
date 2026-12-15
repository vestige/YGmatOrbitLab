"""Command-line entry points.

    uv run python -m app.cli czml 01-leo --source reference \
        --out ../frontend/public/data/01-leo.czml
    uv run python -m app.cli stars --catalog ../.cache/bsc5/catalog.gz --max-vmag 3.0 \
        --out ../frontend/src/data/bright-stars.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.ephemeris.czml import SatelliteEphemerides, build_czml
from app.ephemeris.oem import load_oem
from app.missions import REPO_ROOT, load_mission
from app.stars import read_catalog, stars_document

GMAT_OUTPUT_DIRS = {
    "reference": REPO_ROOT / "gmat" / "reference",
    "output": REPO_ROOT / "gmat" / "output",
}


def mission_czml(mission_id: str, gmat_dir: Path) -> list[dict]:
    mission = load_mission(mission_id)
    out_dir = gmat_dir / mission_id
    satellites = [
        SatelliteEphemerides(
            key=s["key"],
            label=s["label"],
            color_rgba=tuple(s["color_rgba"]),
            inertial=load_oem(out_dir / s["inertial_oem"]),
            fixed=load_oem(out_dir / s["fixed_oem"]),
            description=f"GMAT output: {s['inertial_oem']}, {s['fixed_oem']}",
        )
        for s in mission["visualization"]["satellites"]
    ]
    document = build_czml(f"{mission_id}: {mission['title']}", satellites)
    return json.loads(document.to_json(indent=None))


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    czml = sub.add_parser("czml", help="convert GMAT OEM outputs of a mission to CZML")
    czml.add_argument("mission")
    czml.add_argument("--source", choices=sorted(GMAT_OUTPUT_DIRS), default="reference")
    czml.add_argument("--out", type=Path, required=True)
    stars = sub.add_parser("stars", help="extract bright stars from the BSC5 catalog to JSON")
    stars.add_argument("--catalog", type=Path, required=True)
    stars.add_argument("--max-vmag", type=float, default=3.0)
    stars.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)

    if args.command == "czml":
        data = mission_czml(args.mission, GMAT_OUTPUT_DIRS[args.source])
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(data, separators=(",", ":")))
        print(f"wrote {args.out} ({args.out.stat().st_size / 1e6:.2f} MB, {len(data)} packets)")
    elif args.command == "stars":
        document = stars_document(read_catalog(args.catalog, args.max_vmag), args.max_vmag)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(document, ensure_ascii=False, indent=1) + "\n")
        print(f"wrote {args.out} ({len(document['stars'])} stars, V <= {args.max_vmag})")


if __name__ == "__main__":
    main()
