# Harness Lab · Pluggable Node 22 CLI Adapters

`harness-lab/` provides a zero-dependency Node 22 ES module adapter layer for running one task across multiple pinned upstream CLI harnesses (`codex`, `opencode`) or offline non-live adapters (`replay`, `mock`) in isolated temporary workspaces.

## Architecture

- **`adapters/contract.mjs`**: Shared `HarnessAdapter` interface with four methods:
  1. `preflight(options)` — checks Node 22 requirement, CLI binary on `PATH`, and required API key env vars (never prints secret values).
  2. `prepareWorkspace(task, options)` — copies the clean fixture snapshot into a unique temporary directory.
  3. `run(task, workspace, options)` — executes the harness inside the isolated workspace.
  4. `normalizeEvents(rawResult, context)` — converts stdout, stderr, exit codes, and tool events into one common event schema (`events.mjs`).
- **`adapters/codex.mjs`**: Live adapter invoking `codex exec --json` and parsing JSONL output.
- **`adapters/opencode.mjs`**: Live adapter invoking `opencode run --format json` in non-interactive mode.
- **`adapters/replay.mjs`**: Offline adapter that replays JSON/JSONL traces and tags every output with `mode: "replay"`, `isLive: false`.
- **`adapters/mock.mjs`**: Offline deterministic adapter with zero external binaries or credentials, tagging every output with `mode: "mock"`, `isLive: false`.
- **`adapters/registry.mjs`**: Central `AdapterRegistry` keyed by harness slug (`codex`, `opencode`, `replay`, `mock`).
- **`workspace.mjs`**: Copies a fixture directory into a fresh `os.tmpdir()` directory per run with `reset()` and `cleanup()` while leaving the source fixture untouched.
- **`preflight.mjs`**: CLI script validating Node `>=22` (from `package.json`), CLI binaries on `PATH`, and required API key env vars with actionable fix hints.
- **`runner.mjs`**: Orchestrates single-adapter runs (`runWithAdapter`) and multi-adapter sequential comparisons (`compareAdapters`).

## Quick Start

```sh
# Check environment readiness across all adapters (or specific ones)
npm run harness:preflight
node harness-lab/preflight.mjs --adapter mock,replay --json

# List registered adapters
node harness-lab/cli.mjs list

# Run offline without live binaries or API keys
node harness-lab/cli.mjs run --adapter mock
node harness-lab/cli.mjs run --adapter replay --json

# Run unit and contract tests
npm run test:harness
```

## Adding Another Pinned Harness

To add another pinned upstream harness from `ai-agent/scripts/source-snapshots.json` (for example `deepseek` or `grok`):

1. Create `harness-lab/adapters/<slug>.mjs` extending `HarnessAdapter` and implementing `preflight`, `prepareWorkspace` (inherited), `run`, and `normalizeEvents`.
2. Register the adapter in `AdapterRegistry` via `registerAdapter(adapter)`.
3. No changes to `workspace.mjs` or `runner.mjs` are required.
