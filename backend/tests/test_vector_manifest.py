"""Shared canonicalization vector manifest (`shared/canonical-v1-vectors.json`).

The same file is consumed by the browser parity test in
`tests/canonical.test.ts`, so Python and the browser mirror are checked
against one reviewer-facing fixture.
"""

import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

ROOT = Path(__file__).resolve().parents[2]
VECTORS = ROOT / "shared" / "canonical-v1-vectors.json"


def test_report_vector_manifest_matches_python():
    data = json.loads(VECTORS.read_text(encoding="utf-8"))
    assert data["version"] == "initai-canonical-v1"
    payload = data["report"]["payload"]
    canonical = json.dumps(
        payload,
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    )
    assert canonical == data["report"]["canonical"]
    assert hashlib.sha256(canonical.encode("utf-8")).hexdigest() == data["report"]["sha256"]
    assert data["report"]["sha256"] == "3c4f65ba6f5f906a461877379c75bac37e4a56497bdb43eb664e390381d2d59c"


if __name__ == "__main__":
    test_report_vector_manifest_matches_python()
    print("PASS test_report_vector_manifest_matches_python")
