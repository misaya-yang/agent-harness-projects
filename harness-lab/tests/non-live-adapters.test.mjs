import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { EVENT_TYPES, EXECUTION_MODES, validateNormalizedEvent } from "../events.mjs";
import { runWithAdapter } from "../runner.mjs";

const SAMPLE_FIXTURE = resolve(import.meta.dirname, "../fixtures/sample-task");
const SAMPLE_REPLAY_TRACE = resolve(import.meta.dirname, "../fixtures/sample-replay.jsonl");

describe("Non-live offline adapters: replay & mock", () => {
  test("mock succeeds offline with empty PATH and zero API keys and tags every event as non-live", async () => {
    const cleanEnv = { PATH: "" };
    const result = await runWithAdapter({
      adapter: "mock",
      task: { fixtureDir: SAMPLE_FIXTURE, prompt: "Check offline mode" },
      preflightOptions: { env: cleanEnv },
      runOptions: { env: cleanEnv },
    });

    assert.equal(result.ok, true);
    assert.equal(result.mode, EXECUTION_MODES.MOCK);
    assert.equal(result.isLive, false);
    assert.ok(result.events.length >= 5);

    for (const event of result.events) {
      assert.equal(validateNormalizedEvent(event).valid, true);
      assert.equal(event.adapter, "mock");
      assert.equal(event.mode, EXECUTION_MODES.MOCK);
      assert.equal(event.isLive, false);
      assert.equal(event.meta?.nonLive, true);
    }

    assert.ok(result.events.some(e => e.type === EVENT_TYPES.TOOL_CALL));
    assert.ok(result.events.some(e => e.type === EVENT_TYPES.TOOL_RESULT));
    assert.ok(result.events.some(e => e.type === EVENT_TYPES.MESSAGE));
    assert.equal(result.events.at(-1).type, EVENT_TYPES.RUN_COMPLETED);
  });

  test("replay succeeds offline and NEVER impersonates a live run even when trace records mode=live", async () => {
    const cleanEnv = { PATH: "" };
    const result = await runWithAdapter({
      adapter: "replay",
      task: { fixtureDir: SAMPLE_FIXTURE, tracePath: SAMPLE_REPLAY_TRACE },
      preflightOptions: { env: cleanEnv },
      runOptions: { env: cleanEnv },
    });

    assert.equal(result.ok, true);
    assert.equal(result.mode, EXECUTION_MODES.REPLAY);
    assert.equal(result.isLive, false);
    assert.ok(result.events.length >= 4);

    for (const event of result.events) {
      assert.equal(validateNormalizedEvent(event).valid, true);
      assert.equal(event.adapter, "replay");
      assert.equal(event.mode, EXECUTION_MODES.REPLAY);
      assert.equal(event.isLive, false);
      assert.equal(event.meta?.nonLive, true);
    }

    // Replayed records from codex preserve replayedFrom provenance while staying non-live
    const toolCall = result.events.find(e => e.type === EVENT_TYPES.TOOL_CALL);
    assert.ok(toolCall);
    assert.equal(toolCall.meta?.replayedFrom, "codex");
    assert.equal(toolCall.isLive, false);
  });
});
