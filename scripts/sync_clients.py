"""Refresh the standalone local client copies in sibling JUNS checkouts."""
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = (root / "packages/protocol/client.py").read_bytes()
for product in ("juns-flow", "juns-flow-music"):
    dest = root.parent / product / "browser_client.py"
    if not (dest.parent / "pyproject.toml").is_file():
        raise SystemExit(f"Missing sibling checkout: {product}")
    if "--check" in sys.argv:
        if not dest.is_file() or dest.read_bytes() != source:
            raise SystemExit(f"Client differs: {product}")
    else:
        dest.write_bytes(source)
