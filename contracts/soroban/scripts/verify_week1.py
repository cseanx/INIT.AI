#!/usr/bin/env python3
"""Verify the Week 1 SpatialAttestationRegistry artifact and deployment record."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

CONTRACT_DIR = Path(__file__).resolve().parents[1]
ARTIFACT = CONTRACT_DIR / "artifacts" / "initai_spatial_attestation.wasm"
CHECKSUMS = CONTRACT_DIR / "artifacts" / "SHA256SUMS"
MANIFEST = CONTRACT_DIR / "deployments" / "testnet.json"
BUILT = CONTRACT_DIR / "target" / "wasm32v1-none" / "release" / "initai_spatial_attestation.wasm"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def run(command: list[str]) -> None:
    print(f"$ {' '.join(command)}")
    subprocess.run(command, cwd=CONTRACT_DIR, check=True)


def check(label: str, actual: object, expected: object) -> None:
    if actual != expected:
        raise SystemExit(f"{label}: expected {expected!r}, got {actual!r}")
    print(f"OK  {label}: {actual}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skip-tests", action="store_true", help="skip cargo test")
    parser.add_argument("--skip-build", action="store_true", help="skip cargo build")
    args = parser.parse_args()

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    expected_hash = manifest["wasm"]["sha256"]
    expected_size = manifest["wasm"]["size"]
    contract_id = manifest["contract_id"]

    if not args.skip_tests:
        run(["cargo", "test"])
    if not args.skip_build:
        run(["cargo", "build", "--target", "wasm32v1-none", "--release"])

    if not ARTIFACT.exists():
        raise SystemExit(f"missing committed artifact: {ARTIFACT}")
    check("committed artifact size", ARTIFACT.stat().st_size, expected_size)
    check("committed artifact sha256", sha256(ARTIFACT), expected_hash)

    checksum_line = CHECKSUMS.read_text(encoding="ascii").strip().split()
    check("SHA256SUMS hash", checksum_line[0], expected_hash)
    check("SHA256SUMS file", checksum_line[-1], ARTIFACT.name)

    if not args.skip_build:
        check("rebuilt WASM size", BUILT.stat().st_size, expected_size)
        check("rebuilt WASM sha256", sha256(BUILT), expected_hash)

    print()
    print(f"contract: https://stellar.expert/explorer/testnet/contract/{contract_id}")
    print(f"deploy:   https://stellar.expert/explorer/testnet/tx/{manifest['deploy_tx']}")
    print(f"wasm:     https://stellar.expert/explorer/testnet/tx/{manifest['wasm_upload_tx']}")
    print("Week 1 verification passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
