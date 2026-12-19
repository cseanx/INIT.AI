# Canonicalization Specification (`initai-canonical-v1`)

**Version:** `initai-canonical-v1` — any breaking change bumps the version and keeps v1 vectors passing.

**Status:** Week 2 deliverable — complete and unchanged through Week 3. Backend 10 report + 13 GeoJSON vector tests and frontend parity tests pass.

**Authoritative implementations**

- Reports: `backend/app/services/report_hash.py`
  (`canonical_report_payload` → `canonical_json` → `attestation_hash`)
- GeoJSON layers: `backend/app/services/geojson_hash.py`
  (`canonical_geojson` → `geojson_hash`)
- Browser mirror: `src/services/stellar/attestation.ts`
  (`canonicalize` → `sha256Hex` → `hashReportPayload`)

The same logical report must produce the same 64-hex digest on any machine,
in any language. The backend hash is authoritative when the client is online;
the browser mirror is an offline fallback.

---

## 1. Report input (authoritative for attestations)

The report **as stored in PostgreSQL** is hashed — never client-supplied
content. The backend is the single source of truth.

### Field set

Exactly the frontend `ReportPayload`, built from the stored row in
`canonical_report_payload()`:

```text
title, type, status, area, city, coverage, periodStart, periodEnd,
preparedBy, autoPriorityAreas, datasets, areas, sections, recommendations,
avgSurfaceTemp, peakTemp, peakArea, criticalCount, highCount, moderateCount,
avgCanopy, mitigationProjects, generatedAt
```

Excluded on purpose: database `id`, `created_at`, `barangay_id`, and other
DB-side metadata. The proof covers **report content only**. Editing a listed
field changes the digest; editing nothing keeps it stable.

`prev_hash` is not part of the hashed payload. It links versions on-chain;
each version hashes independently.

### Serialization rules

1. Object keys are sorted alphabetically, recursively. Arrays keep their order.
2. JSON is compact — no spaces between keys and values.
3. Text is normalized to Unicode **NFC** and written as raw UTF-8; non-ASCII
   characters are **not** escaped (`Muñoz`, not `Mu\u00f1oz`). A composed and a
   decomposed spelling of the same character produce one digest.
4. Whole-number floats are written as integers (`36`, never `36.0`).
5. Timestamps are ISO-8601 UTC. Naive datetimes are treated as UTC.
6. The digest is SHA-256 over the exact UTF-8 bytes, rendered as 64 lowercase
   hex characters.

Equivalent expressions:

```python
# Python (authoritative)
hashlib.sha256(
    json.dumps(payload, sort_keys=True, separators=(",", ":"),
               ensure_ascii=False).encode("utf-8")
).hexdigest()
```

```ts
// JS mirror (offline fallback; server hash wins when online)
await sha256Hex(canonicalize(payload))
```

### Report test vectors

`backend/tests/test_report_hash.py` contains ten tests:

| # | Vector | What it asserts |
|---|---|---|
| 1 | determinism | Same input produces the same 64-character digest. |
| 2 | content change | Editing `recommendations` produces a different digest. |
| 3 | database-id independence | `id=1` and `id=999` produce the same digest. |
| 4 | integral floats | `36.0` and `36` serialize identically. |
| 5 | known vector | Matches a manual SHA-256 over the canonical JSON and the fixed digest below. |
| 6 | Unicode | Raw `Muñoz, José` UTF-8 remains stable. |
| 7 | NFC normalization | Composed and decomposed spellings hash identically. |
| 8 | nested Unicode | NFC applies inside arrays and recommendation text. |
| 9 | naive timestamp | A naive `generated_at` is treated as UTC. |
| 10 | empty/null fields | Empty arrays and null optional fields serialize stably. |

**Known digest for the test fixture** (`make_report()` in
`backend/tests/test_report_hash.py`, verified 2026-12-08):

```text
3c4f65ba6f5f906a461877379c75bac37e4a56497bdb43eb664e390381d2d59c
```

Run from `backend/`:

```bash
python -m pytest tests/test_report_hash.py -q   # 10 passed
```

The same fixture is published in `shared/canonical-v1-vectors.json` and is
loaded by the browser parity test in `tests/canonical.test.ts`.

---

## 2. GeoJSON annex (layer-data provenance)

**Scope:** `backend/app/services/geojson_hash.py`.

Reports hash a `ReportPayload` whose `areas` field may be derived from GeoJSON
layers. Raw GeoJSON, imagery, and LST grids are never placed on-chain. The
annex hashes spatial inputs off-chain for provenance.

### Rules (extends §1)

1. Sorted keys, compact JSON, raw UTF-8, integral floats as integers.
2. Coordinates are rounded to six decimal places (~11 cm), absorbing float
   noise across languages. This applies inside `coordinates` and `bbox` arrays
   only.
3. `FeatureCollection.features` order is preserved.

### GeoJSON test vectors

`backend/tests/test_geojson_hash.py` contains thirteen tests:

| # | Vector | What it asserts |
|---|---|---|
| 1 | determinism | Same input produces the same digest. |
| 2 | key-order independence | Reordered object keys produce the same digest. |
| 3 | content change | A changed property produces a different digest. |
| 4 | coordinate rounding | `121.1800000001` and `121.18` hash identically. |
| 5 | integral floats | `121.0` serializes as `121`, matching JavaScript. |
| 6 | known vector | Matches a manual SHA-256 over the canonical GeoJSON and the fixed digest below. |
| 7 | Unicode | Raw Unicode is preserved. |
| 8 | string round trip | `geojson_hash_of_str` matches object hashing. |
| 9 | invalid JSON | Invalid JSON raises `ValueError`. |
| 10 | NFC normalization | Composed and decomposed property text hash identically. |
| 11 | nested Unicode | NFC applies inside nested property objects. |
| 12 | bbox rounding | `bbox` coordinates receive the same 6-decimal treatment. |
| 13 | feature order | Reordering `features` changes the digest. |

**Known digest for the test fixture** (`sample_fc()` in
`backend/tests/test_geojson_hash.py`, verified 2026-12-08):

```text
1ce5b2986352ab674c71d851e5d2b6595da56fd1ee65a7fded7ec28eeee81888
```

Run from `backend/`:

```bash
python -m pytest tests/test_geojson_hash.py -q   # 13 passed
```

Endpoint: `POST /api/stellar/geojson-hash` accepts arbitrary GeoJSON and
returns `{canonicalJson, hash}`. It is public and requires no authentication.

---

## 3. Cross-language equivalence

| Concern | Python | JavaScript |
|---|---|---|
| Key sorting | `sort_keys=True` (recursive) | `canonicalize()` sorts `Object.keys` recursively |
| Compact output | `separators=(",", ":")` | Manual `join(",")`, no spaces |
| UTF-8 | `ensure_ascii=False` + `.encode("utf-8")` | `TextEncoder` + `crypto.subtle.digest` |
| Unicode NFC | `_nfc()` before serialization | `value.normalize("NFC")` in `canonicalize()` |
| `36.0` → `36` | `_num()` | Native `JSON.stringify(36.0) === "36"` |
| Coordinates | `round(x, 6)` in `coordinates` / `bbox` | Same rule in the GeoJSON annex |

The browser parity test (`tests/canonical.test.ts`) loads
`shared/canonical-v1-vectors.json` and asserts the same `3c4f…d59c` digest with
the actual browser `canonicalize` / `sha256Hex` functions. Run it with
`npm test`.

The client prefers `GET /api/reports/{id}/xdr-prepare` when online; it returns
the server-authoritative hash, `prevHash`, contract ID, and invocation args.
The older `attestation-message` endpoint remains as a compatibility fallback.
The backend rejects a submitted proof whose claimed hash does not match the
current report.

---

## 4. Worked example

An active v3 production attestation for report 22 has:

```text
report_id: 22
digest:    1779da39a1e586d084044616438a9e18b8f6437ed232e46106b6281946ba142b
contract:  CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3
tx:        4fcb2957ab824b2863e53fd94f5fcd7dffdf07195a9fb7a82d409ad0ac2fd532
ledger:    6288665
```

The v3 contract also carries three smoke-test attestations (including the
revision chain `bb…bb` → `cc…cc` with `prev_hash`). Earlier report 7 and other
receipts on superseded contracts remain verifiable against the contract recorded
with each proof (see the root README transaction receipts).

The exact canonical JSON and digest for any stored report can be reproduced
with `canonical_json(report)` and `attestation_hash(report)` from the backend
service. The report fixture in the test file is the reviewer-facing example.

---

## 5. Versioning and review checklist

- `initai-canonical-v1` is current.
- Any change to the field set, rounding, escaping, or float rules must bump the
  version and keep v1 vectors passing so old proofs remain verifiable.
- `prev_hash` additions did not change v1; linkage is metadata, not hashed
  content.

Reviewer checklist:

1. Run the 10 report tests and 13 GeoJSON tests.
2. Run `npm test` and confirm the browser parity test passes.
3. Confirm the known fixture digests above.
4. Compare the Python and JavaScript serialization rules.
5. Confirm the public GeoJSON endpoint returns the same canonical JSON that
   the service produces.
