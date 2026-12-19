import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { analyzeRunRecords, generateMarkdownReport } from "../src/report.mjs";
import { parseAndValidateJsonl } from "../src/schema-validator.mjs";

const CLI = fileURLToPath(new URL("../cli.mjs", import.meta.url));
const REPORTER = fileURLToPath(new URL("../report.mjs", import.meta.url));
const DESCRIPTOR = new URL("../fixtures/list-entries.task.json", import.meta.url);
const TASK = fileURLToPath(DESCRIPTOR);
const FIXTURE = fileURLToPath(new URL("../fixtures/sample-task", import.meta.url));
const TRACE = fileURLToPath(new URL("../fixtures/list-entries-replay.jsonl", import.meta.url));
const HISTORICAL = fileURLToPath(new URL("../fixtures/harness-replay-runs.jsonl", import.meta.url));
const isolatedEnv = { PATH: "", TMPDIR: tmpdir(), TEMP: tmpdir(), TMP: tmpdir() };

function runCli(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env: isolatedEnv });
}

function runReporter(args, input) {
  return spawnSync(process.execPath, [REPORTER, ...args], { encoding: "utf8", input, env: isolatedEnv });
}

test("scored mock and replay stream passes the reporter with no upstream binaries or credentials", () => {
  const run = runCli(["run", "--adapter", "mock,replay", "--task", TASK, "--run-records"]);
  assert.equal(run.status, 0, run.stderr);
  const { records, errors } = parseAndValidateJsonl(run.stdout);
  assert.deepEqual(errors, []);
  assert.equal(records.length, 2);
  assert.notEqual(records[0].run_id, records[1].run_id);
  assert.deepEqual(records.map(record => record.task_id), ["list-workspace-entries/v1", "list-workspace-entries/v1"]);
  assert.deepEqual(records.map(record => [record.harness, record.execution_mode, record.success]), [
    ["mock", "mock", true],
    ["replay", "replay", true],
  ]);
  for (const record of records) {
    assert.equal(record.steps, null);
    assert.equal(record.failure_recovery, null);
  }
  assert.ok(Number.isFinite(records[0].duration_ms));
  assert.equal(records[1].duration_ms, null);
  const report = runReporter(["--k", "1", "-"], run.stdout);
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /MIXED PROVENANCE WARNING/);
  assert.match(report.stdout, /NON-LIVE \(mock\)/);
  assert.match(report.stdout, /NON-LIVE \(replay\)/);
  assert.doesNotMatch(report.stdout, /PROVENANCE: LIVE/);
  assert.doesNotMatch(report.stdout, /\| 0 \/ 0\.00 \| 0 \| 0\.0%/);

  const repeat = runCli(["run", "--adapter", "mock", "--task", TASK, "--run-records"]);
  assert.equal(repeat.status, 0, repeat.stderr);
  const next = JSON.parse(repeat.stdout);
  assert.equal(next.task_id, records[0].task_id);
  assert.notEqual(next.run_id, records[0].run_id);
});

test("runner exit zero from an adapter is not a passing grade, and failing grades are still emitted", async () => {
  const temp = await mkdtemp(join(tmpdir(), "harness-scoring-"));
  try {
    const descriptor = JSON.parse(await readFile(DESCRIPTOR, "utf8"));
    descriptor.task_id = "different-expected-answer/v1";
    descriptor.grade.expected = "wrong.txt";
    descriptor.fixture = FIXTURE;
    descriptor.replay_trace = TRACE;
    const path = join(temp, "wrong.task.json");
    await writeFile(path, JSON.stringify(descriptor));
    const run = runCli(["run", "--adapter", "mock,replay", "--task", path, "--run-records"]);
    assert.equal(run.status, 1, run.stderr);
    const { records, errors } = parseAndValidateJsonl(run.stdout);
    assert.deepEqual(errors, []);
    assert.equal(records.length, 2);
    assert.deepEqual(records.map(record => record.success), [false, false]);
    assert.deepEqual(records.map(record => record.task_id), Array(2).fill(descriptor.task_id));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("a replay with the right message but no terminal event cannot pass", async () => {
  const temp = await mkdtemp(join(tmpdir(), "harness-incomplete-"));
  try {
    const descriptor = JSON.parse(await readFile(DESCRIPTOR, "utf8"));
    descriptor.fixture = FIXTURE;
    descriptor.replay_trace = "incomplete.jsonl";
    const path = join(temp, "incomplete.task.json");
    await writeFile(path, JSON.stringify(descriptor));
    const [message] = (await readFile(TRACE, "utf8")).split("\n");
    await writeFile(join(temp, descriptor.replay_trace), message);
    const run = runCli(["run", "--adapter", "replay", "--task", path, "--run-records"]);
    assert.equal(run.status, 1, run.stderr);
    const record = JSON.parse(run.stdout);
    assert.equal(record.execution_mode, "replay");
    assert.equal(record.success, false);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("missing live prerequisites emit no graded record and do not invoke a live model", () => {
  const run = runCli(["run", "--adapter", "codex", "--task", TASK, "--run-records"]);
  assert.equal(run.status, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /codex preflight failed/);
});

test("legacy --json stays a diagnostics array and --run-records requires a task descriptor", () => {
  const run = runCli(["run", "--adapter", "mock", "--json"]);
  assert.equal(run.status, 0, run.stderr);
  const output = JSON.parse(run.stdout);
  assert.ok(Array.isArray(output));
  assert.equal(output[0].ok, true);
  assert.ok(Array.isArray(output[0].events));

  assert.equal(runCli(["run", "--run-records"]).status, 2);
  assert.equal(runCli(["run", "--task", TASK, "--run-records", "--json"]).status, 2);
  assert.equal(runCli(["run", "--task", TASK, "--run-records", "--trace", TRACE]).status, 2);
});

test("reporter counts exact repeated run IDs once; different content for the same ID fails with locations", async () => {
  const historical = await readFile(HISTORICAL, "utf8");
  const first = JSON.parse(historical.split("\n")[0]);
  const reordered = Object.fromEntries(Object.entries(first).reverse());
  const duplicates = runReporter(["--validate-only", HISTORICAL, "-"], JSON.stringify(reordered));
  assert.equal(duplicates.status, 0, duplicates.stderr);
  assert.match(duplicates.stdout, /Validated 4 run records/);
  assert.match(duplicates.stderr, /Ignored 1 duplicate/);
  assert.equal(analyzeRunRecords([first, reordered]).totalRecords, 1);

  const conflicting = { ...first, success: !first.success };
  const conflict = runReporter(["--validate-only", HISTORICAL, "-"], JSON.stringify(conflicting));
  assert.notEqual(conflict.status, 0);
  assert.equal(conflict.stdout, "");
  assert.match(conflict.stderr, /<stdin>:1: Conflicting contents for run_id "replay-codex-001"; first seen at .*harness-replay-runs\.jsonl:1/);
  assert.throws(() => analyzeRunRecords([first, conflicting]), /Conflicting contents for run_id/);
});

test("pass@k/pass^k use qualifying attempts, not an extrapolation from one outcome", async () => {
  const sample = await readFile(HISTORICAL, "utf8");
  const { records, errors } = parseAndValidateJsonl(sample);
  assert.deepEqual(errors, []);
  const md = generateMarkdownReport(records, { k: 3 });
  assert.match(md, /\| N\/A \| N\/A \| 0\/2 \|/);

  const row = records[0];
  const attempts = [true, true, false].map((success, i) => ({ ...row, run_id: `attempt-${i}`, success }));
  const scores = analyzeRunRecords(attempts, { k: 2 }).groups[0].harnesses[0];
  assert.equal(scores.passAtK, 1);
  assert.ok(Math.abs(scores.passHatK - 1 / 3) < 1e-12);
  const unmatchedCounts = analyzeRunRecords([attempts[0], attempts[1], { ...attempts[2], harness: "other" }], { k: 2 });
  assert.equal(unmatchedCounts.groups[0].pairedComparisons.length, 0);
});
