"""Mission metadata (missions/<id>/mission.toml) loader."""

from __future__ import annotations

import tomllib
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
MISSIONS_DIR = REPO_ROOT / "missions"


def load_mission(mission_id: str, missions_dir: Path = MISSIONS_DIR) -> dict[str, Any]:
    path = missions_dir / mission_id / "mission.toml"
    with path.open("rb") as f:
        mission = tomllib.load(f)
    if mission.get("id") != mission_id:
        raise ValueError(f"mission id mismatch in {path}: {mission.get('id')!r}")
    return mission


def list_mission_ids(missions_dir: Path = MISSIONS_DIR) -> list[str]:
    return sorted(p.parent.name for p in missions_dir.glob("*/mission.toml"))
