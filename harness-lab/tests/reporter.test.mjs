import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { parseAndValidateJsonl } from "../src/schema-validator.mjs";
import { analyzeRunRecords, generateMarkdownReport } from "../src/report.mjs";

const CLI_PATH = fileURLToPath(new URL("../report.mjs", import.meta.url));
const FIXTURE_PATH = fileURLToPath(
  new URL("../fixtures/harness-replay-runs.jsonl", import.meta.url),
);

function makeRecord(overrides) {
  return {
    run_id: "run-1",
    task_id: "task-1",
    harness: "codex-exec",
    execution_mode: "live",
    provenance_note: "Live staging run",
    success: true,
    steps: 4,
    duration_ms: 1000,
    failure_recovery: {
      injected_fault: "none",
      retries: 0,
      duplicate_payouts: 0,
      recovered: true,
      recovery_path: "none",
    },
    ...overrides,
  };
}

describe("Markdown provenance reporter", () => {
  it("generates a replay provenance report from harness-replay-runs.jsonl", () => {
    const text = readFileSync(FIXTURE_PATH, "utf8");
    const { records, errors } = parseAndValidateJsonl(text, "harness-replay-runs.jsonl");
    assert.deepEqual(errors, []);

    const md = generateMarkdownReport(records, {
      k: 3,
      sources: ["harness-replay-runs.jsonl"],
    });

    // Mandatory provenance banner at top
    assert.match(md, /PROVENANCE: NON-LIVE \(replay\)/);
    assert.match(md, /Execution modes present: `replay`/);
    assert.doesNotMatch(md, /MIXED PROVENANCE/);

    // Both harnesses present with expected metrics
    assert.match(md, /`codex-exec`/);
    assert.match(md, /`opencode-run`/);
    assert.match(md, /100\.0% \(2\/2\)/);
    assert.match(md, /50\.0% \(1\/2\)/);
    assert.match(md, /Exact binomial \(two-sided\)/);
  });

  it("emits MIXED PROVENANCE warning and blocks unlabeled cross-mode aggregation", () => {
    const liveRecords = [
      makeRecord({ run_id: "live-1", task_id: "t1", harness: "codex-exec", execution_mode: "live", success: true }),
      makeRecord({ run_id: "live-2", task_id: "t1", harness: "opencode-run", execution_mode: "live", success: false }),
    ];
    const replayRecords = [
      makeRecord({
        run_id: "rep-1",
        task_id: "t1",
        harness: "codex-exec",
        execution_mode: "replay",
        provenance_note: "Replay fixture",
        success: false,
      }),
      makeRecord({
        run_id: "rep-2",
        task_id: "t1",
        harness: "opencode-run",
        execution_mode: "replay",
        provenance_note: "Replay fixture",
        success: true,
      }),
    ];

    const combined = [...liveRecords, ...replayRecords];
    const analysis = analyzeRunRecords(combined, { k: 3 });
    assert.equal(analysis.mixedProvenance, true);
    assert.deepEqual(analysis.executionModes, ["live", "replay"]);
    assert.equal(analysis.groups.length, 2);

    // Live group has codex-exec 100%, opencode-run 0% (NOT merged to 50%)
    const liveGroup = analysis.groups[0];
    assert.equal(liveGroup.executionMode, "live");
    assert.equal(liveGroup.harnesses.find((h) => h.harness === "codex-exec").successRate, 1);
    assert.equal(liveGroup.harnesses.find((h) => h.harness === "opencode-run").successRate, 0);

    // Replay group has codex-exec 0%, opencode-run 100%
    const replayGroup = analysis.groups[1];
    assert.equal(replayGroup.executionMode, "replay");
    assert.equal(replayGroup.harnesses.find((h) => h.harness === "codex-exec").successRate, 0);
    assert.equal(replayGroup.harnesses.find((h) => h.harness === "opencode-run").successRate, 1);

    const md = generateMarkdownReport(combined, { k: 3 });
    assert.match(md, /MIXED PROVENANCE WARNING/);
    assert.match(md, /Execution modes present: `live, replay`/);
    assert.match(md, /## Execution Mode: `live` — LIVE/);
    assert.match(md, /## Execution Mode: `replay` — NON-LIVE \(replay\)/);
  });

  it("emits LIVE banner for live-only logs and NON-LIVE (mock) for mock-only logs", () => {
    const liveMd = generateMarkdownReport([makeRecord({ execution_mode: "live" })]);
    assert.match(liveMd, /PROVENANCE: LIVE \(`live`\)/);

    const mockMd = generateMarkdownReport([
      makeRecord({ execution_mode: "mock", provenance_note: "Synthetic mock run" }),
    ]);
    assert.match(mockMd, /PROVENANCE: NON-LIVE \(mock\)/);
  });

  it("CLI exits 0 on valid fixture and non-zero on invalid JSONL or missing execution_mode", () => {
    const stdout = execFileSync(process.execPath, [CLI_PATH, FIXTURE_PATH], {
      encoding: "utf8",
    });
    assert.match(stdout, /PROVENANCE: NON-LIVE \(replay\)/);
    assert.match(stdout, /`codex-exec`/);
    assert.match(stdout, /`opencode-run`/);

    const tmpDir = mkdtempSync(join(tmpdir(), "harness-lab-test-"));
    try {
      const badFile = join(tmpDir, "missing-mode.jsonl");
      const badRec = makeRecord();
      delete badRec.execution_mode;
      writeFileSync(badFile, `${JSON.stringify(badRec)}\n`, "utf8");

      const res = spawnSync(process.execPath, [CLI_PATH, badFile], {
        encoding: "utf8",
      });
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /execution_mode/);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
