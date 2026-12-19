# Harness Lab — JSONL Run-Record Schema & Provenance Reporter

Portable JSONL schema and zero-dependency Node.js 22+ CLI reporter for validating and comparing agent harness runs with explicit execution-mode provenance (`live`, `replay`, or `mock`).

## Files

- `schemas/run-record.schema.json` — JSON Schema (Draft 2020-12) for a single JSONL run record.
- `fixtures/harness-replay-runs.jsonl` — Deterministic 4-line replay fixture comparing `codex-exec` and `opencode-run`.
- `src/schema-validator.mjs` — Pure Node.js validator backed directly by `schemas/run-record.schema.json`.
- `src/report.mjs` — Markdown provenance report generator using shared statistical formulas (`pass@k`, `pass^k`, `phi`, `compare`) from `ai-agent/src/modules/eval-stats.mjs`.
- `report.mjs` — CLI entrypoint.

## Usage

Validate and generate a Markdown report from the deterministic replay fixture:

```sh
node harness-lab/report.mjs harness-lab/fixtures/harness-replay-runs.jsonl
```

Validate one or more JSONL files without generating Markdown:

```sh
node harness-lab/report.mjs --validate-only harness-lab/fixtures/harness-replay-runs.jsonl
```

Write the report to a file with a custom `pass@k` / `pass^k` horizon:

```sh
node harness-lab/report.mjs --k 5 --out report.md harness-lab/fixtures/harness-replay-runs.jsonl
```

## Provenance Guardrails

- Every JSONL line must include `execution_mode` (`"live"`, `"replay"`, or `"mock"`) and `failure_recovery`.
- The CLI exits with a non-zero status code if any line fails JSON parsing or schema validation.
- Every generated Markdown report begins with a prominent provenance banner (`LIVE (live)`, `NON-LIVE (replay)`, `NON-LIVE (mock)`, or `MIXED PROVENANCE WARNING`).
- Mixed-mode inputs never merge `live` records with `replay` or `mock` records; per-harness summaries and paired comparisons are strictly partitioned by `execution_mode`.

## Tests

```sh
node --test harness-lab/tests/*.test.mjs
```
