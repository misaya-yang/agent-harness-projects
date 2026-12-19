import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { EVENT_TYPES, EXECUTION_MODES } from "./events.mjs";
import { validateRunRecord } from "./src/schema-validator.mjs";

const GRADER_TYPE = "final-message-equals";
const PROVENANCE = {
  live: "Live harness attempt graded locally from normalized assistant output.",
  replay: "Offline playback of a supplied event trace. Not a live harness result.",
  mock: "Offline deterministic mock attempt. Not a live harness result.",
};

const nonempty = value => typeof value === "string" && value.trim().length > 0;
const normalizeAnswer = value => value.replace(/\r\n/g, "\n").trim();
const measuredDuration = value => Number.isFinite(value) && value >= 0 ? value : null;

export async function loadScoredTask(taskFile) {
  const absolutePath = resolve(taskFile);
  const source = JSON.parse(await readFile(absolutePath, "utf8"));
  if (
    source?.version !== 1 ||
    !nonempty(source.task_id) ||
    !nonempty(source.fixture) ||
    !nonempty(source.prompt) ||
    source.grade?.type !== GRADER_TYPE ||
    !nonempty(source.grade.expected) ||
    (source.replay_trace !== undefined && !nonempty(source.replay_trace))
  ) {
    throw new Error("Invalid task: expected version 1, task_id, fixture, prompt, and a final-message-equals grade; replay_trace is optional.");
  }

  const base = dirname(absolutePath);
  return {
    id: source.task_id,
    fixtureDir: resolve(base, source.fixture),
    prompt: source.prompt,
    tracePath: source.replay_trace ? resolve(base, source.replay_trace) : undefined,
    grade: { type: GRADER_TYPE, expected: normalizeAnswer(source.grade.expected) },
  };
}

export function scoreRun(task, result) {
  if (!result.preflight?.ok || !nonempty(result.workspaceId)) {
    throw new Error("Cannot score a run that did not start after preflight.");
  }

  const finalMessage = result.events.findLast(
    event => event.type === EVENT_TYPES.MESSAGE && event.payload.role === "assistant",
  );
  const actual = finalMessage?.payload.text;
  const replayedCompletion = result.mode === EXECUTION_MODES.REPLAY
    ? result.rawResult?.records?.findLast(event => event?.type === EVENT_TYPES.RUN_COMPLETED)?.payload
    : null;
  const completed = result.mode === EXECUTION_MODES.REPLAY
    ? replayedCompletion?.exitCode === 0 && replayedCompletion?.ok !== false
    : result.ok === true;
  const success = completed &&
    typeof actual === "string" && normalizeAnswer(actual) === task.grade.expected;

  const duration = result.mode === EXECUTION_MODES.REPLAY
    ? replayedCompletion?.durationMs
    : result.rawResult?.durationMs;

  const record = {
    run_id: result.workspaceId,
    task_id: task.id,
    harness: result.adapter,
    execution_mode: result.mode,
    provenance_note: PROVENANCE[result.mode],
    success,
    steps: null,
    duration_ms: measuredDuration(duration),
    failure_recovery: null,
  };

  const check = validateRunRecord(record);
  if (!check.valid) throw new Error(`Invalid scored run: ${check.errors.join("; ")}`);
  return record;
}
