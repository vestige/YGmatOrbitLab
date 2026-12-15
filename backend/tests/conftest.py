"""Shared fixtures.

GMAT の出力ディレクトリは既定でリポジトリにコミット済みの参照出力
(gmat/reference/) を使う。GMAT を実行した直後の出力を検証したい場合は
ORBITLAB_GMAT_OUTPUT_DIR=gmat/output を指定する（make test-gmat が使用）。
"""

import os
from pathlib import Path

import pytest

from app.missions import REPO_ROOT


@pytest.fixture(scope="session")
def repo_root() -> Path:
    return REPO_ROOT


@pytest.fixture(scope="session")
def gmat_output_root(repo_root: Path) -> Path:
    configured = os.environ.get("ORBITLAB_GMAT_OUTPUT_DIR")
    root = Path(configured) if configured else repo_root / "gmat" / "reference"
    if not root.is_absolute():
        root = repo_root / root
    return root
