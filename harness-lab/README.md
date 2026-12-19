# Harness Lab

A Node.js 22+ lab for comparing the same graded task across agent CLI adapters.
The lab has no runtime dependencies and needs no credentials in mock or replay mode.

## Quick start: offline and scored

```sh
node harness-lab/cli.mjs run --adapter mock,replay \
  --task harness-lab/fixtures/list-entries.task.json --run-records > runs.jsonl
node harness-lab/report.mjs --k 1 runs.jsonl
npm run test:harness
```

These two attempts are graded against the same task, but appear in different
report sections. Mock results and synthetic replay traces are never benchmark
evidence about a live model. For a report with two harnesses within the same
mode, use the illustrative `harness-lab/fixtures/harness-replay-runs.jsonl`:

```sh
node harness-lab/report.mjs harness-lab/fixtures/harness-replay-runs.jsonl
node harness-lab/report.mjs --validate-only harness-lab/fixtures/harness-replay-runs.jsonl
```

The report also accepts `-` for one JSONL stream on stdin and `--out report.md`.
A scored run can pipe directly into the reporter; check the runner's exit status
too (e.g. `set -o pipefail` in Bash) when deciding whether the task passed.

## Shared task and adapter contracts

Version 1 task descriptors have a stable, versioned `task_id`, a path to an
immutable `fixture` directory, a `prompt`, an optional `replay_trace` path, and a
`grade` with `type: "final-message-equals"` and `expected`. Paths are relative
to the descriptor. The grader compares the final normalized assistant answer,
ignoring outer whitespace and CRLF differences; CLI exit zero alone does not
pass. A failed score is written as `success: false`, and the runner exits
nonzero. Preflight failures never emit scored records. Keep the task descriptor
and its expected output separate from the fixture directory.

Each adapter implements `preflight`, `prepareWorkspace`, `run`, and
`normalizeEvents`; register new adapters in `adapters/registry.mjs`.
The lab copies regular files and directories for each attempt, excluding existing
Git metadata and rejecting symbolic links or special files. Codex uses a fresh local Git repository created inside that copy; install Git as
well as Codex for its live adapter. A temporary working directory is not an
OS sandbox; the upstream tools still control their own permissions.

```sh
node harness-lab/cli.mjs list
node harness-lab/preflight.mjs --adapter mock,replay
node harness-lab/cli.mjs run --adapter mock,replay --json
```

The last command emits the original JSON diagnostics, not graded JSONL.
Live Codex/OpenCode are opt-in; preflight checks for the binaries and supported
API key variables without printing values. Source snapshot metadata documents
the upstream reference, not the version of the installed CLI.

## Run records and reporting

- Each line matches `schemas/run-record.schema.json` and explicitly marks
  `execution_mode` as `live`, `replay`, or `mock`. A replay stays non-live
  even if the source events were tagged live. Mixed reports partition summaries
  and comparisons; nothing pools different modes.
- Identical repeats of a `run_id` count once; a reused ID with different
  contents fails validation. An actual rerun gets its own ID.
- `pass@k` and `pass^k` estimate at least one and all successes over random
  k-subsets of the attempts for each task. The per-harness average is equally
  weighted by task. It is unavailable if any task has fewer than k attempts;
  the table gives eligible-task coverage. Paired comparisons are based on
  shared tasks with the same attempt count on both sides, with a task classified
  as passing when at least half of its attempts succeed.
- An unmeasured step count, duration, or failure-recovery outcome is `null`,
  not zero. Replays use a duration recorded in the trace only; the time it takes
  to replay a file is not credited to the original harness.
