import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmod, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createCodexAdapter, createOpenCodeAdapter } from "../adapters/index.mjs";
import { EVENT_TYPES, EXECUTION_MODES, validateNormalizedEvent } from "../events.mjs";
import { runWithAdapter } from "../runner.mjs";

const SAMPLE_FIXTURE = resolve(import.meta.dirname, "../fixtures/sample-task");

describe("Live adapters: codex & opencode contract tests", () => {
  test("codex invokes `codex exec --json` and normalizes JSONL tool calls, messages, stderr, and exit code", async () => {
    const adapter = createCodexAdapter();
    let capturedCall = null;

    const mockJsonl = [
      JSON.stringify({ type: "thread.started", thread_id: "thr_123" }),
      JSON.stringify({ type: "turn.started" }),
      JSON.stringify({
        type: "item.started",
        item: { id: "cmd_1", type: "command_execution", command: "cat notes.txt" },
      }),
      JSON.stringify({
        type: "item.completed",
        item: {
          id: "cmd_1",
          type: "command_execution",
          command: "cat notes.txt",
          aggregated_output: "1. Always run each harness in an isolated temporary workspace.",
          exit_code: 0,
          status: "completed",
        },
      }),
      JSON.stringify({
        type: "item.completed",
        item: { id: "msg_1", type: "agent_message", text: "Summarized the three invariants." },
      }),
      JSON.stringify({ type: "turn.completed" }),
      "non-json diagnostic line",
    ].join("\n");

    const ws = await adapter.prepareWorkspace({ fixtureDir: SAMPLE_FIXTURE });
    try {
      const raw = await adapter.run(
        { prompt: "Summarize notes.txt", model: "gpt-5-codex" },
        ws,
        {
          spawnProcess: async (command, args, opts) => {
            capturedCall = { command, args, cwd: opts.cwd };
            return {
              command,
              args,
              cwd: opts.cwd,
              startedAt: "2026-12-19T00:00:00.000Z",
              completedAt: "2026-12-19T00:00:01.000Z",
              durationMs: 1000,
              stdout: mockJsonl,
              stderr: "warning: experimental flag\n",
              exitCode: 0,
              signal: null,
              timedOut: false,
              error: null,
            };
          },
        },
      );

      assert.equal(capturedCall.command, "codex");
      assert.deepEqual(capturedCall.args, ["exec", "--json", "--model", "gpt-5-codex", "Summarize notes.txt"]);
      assert.equal(capturedCall.cwd, ws.path);
      assert.equal(execFileSync("git", ["-C", ws.path, "rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim(), await realpath(ws.path));
      assert.equal(execFileSync("git", ["-C", ws.path, "rev-parse", "--is-inside-work-tree"], { encoding: "utf8" }).trim(), "true");

      const events = adapter.normalizeEvents(raw, { workspaceId: ws.id, taskId: "t1" });
      for (const event of events) {
        assert.equal(validateNormalizedEvent(event).valid, true);
        assert.equal(event.adapter, "codex");
        assert.equal(event.mode, EXECUTION_MODES.LIVE);
        assert.equal(event.isLive, true);
      }

      assert.equal(events[0].type, EVENT_TYPES.RUN_STARTED);
      assert.ok(events.some(e => e.type === EVENT_TYPES.TOOL_CALL && e.payload.callId === "cmd_1"));
      assert.ok(events.some(e => e.type === EVENT_TYPES.TOOL_RESULT && e.payload.callId === "cmd_1" && !e.payload.isError));
      assert.ok(events.some(e => e.type === EVENT_TYPES.MESSAGE && e.payload.text === "Summarized the three invariants."));
      assert.ok(events.some(e => e.type === EVENT_TYPES.STDOUT && e.payload.text === "non-json diagnostic line"));
      assert.ok(events.some(e => e.type === EVENT_TYPES.STDERR && e.payload.text === "warning: experimental flag"));
      assert.equal(events.at(-1).type, EVENT_TYPES.RUN_COMPLETED);
      assert.equal(events.at(-1).payload.ok, true);
      assert.equal(events.at(-1).payload.exitCode, 0);
    } finally {
      await ws.cleanup();
    }
  });

  test("opencode invokes `opencode run --format json` and normalizes JSONL events, stderr, and exit code", async () => {
    const adapter = createOpenCodeAdapter();
    let capturedCall = null;

    const mockStream = [
      JSON.stringify({ type: "step_start", timestamp: 1766102400000 }),
      JSON.stringify({
        type: "tool_use",
        timestamp: 1766102400500,
        part: {
          callID: "oc_call_1",
          tool: "read",
          state: {
            status: "completed",
            input: { filePath: "notes.txt" },
            output: "1. Always run each harness in an isolated temporary workspace.",
          },
        },
      }),
      JSON.stringify({
        type: "text",
        timestamp: 1766102401000,
        part: { text: "OpenCode summary of invariants." },
      }),
      JSON.stringify({ type: "step_finish", timestamp: 1766102401200 }),
    ].join("\n");

    const ws = await adapter.prepareWorkspace({ fixtureDir: SAMPLE_FIXTURE });
    try {
      const raw = await adapter.run(
        { prompt: "Summarize notes.txt" },
        ws,
        {
          spawnProcess: async (command, args, opts) => {
            capturedCall = { command, args, cwd: opts.cwd };
            return {
              command,
              args,
              cwd: opts.cwd,
              startedAt: "2026-12-19T00:00:00.000Z",
              completedAt: "2026-12-19T00:00:02.000Z",
              durationMs: 2000,
              stdout: mockStream,
              stderr: "",
              exitCode: 0,
              signal: null,
              timedOut: false,
              error: null,
            };
          },
        },
      );

      assert.equal(capturedCall.command, "opencode");
      assert.deepEqual(capturedCall.args, ["run", "--format", "json", "Summarize notes.txt"]);
      assert.equal(capturedCall.cwd, ws.path);

      const events = adapter.normalizeEvents(raw, { workspaceId: ws.id });
      for (const event of events) {
        assert.equal(validateNormalizedEvent(event).valid, true);
        assert.equal(event.adapter, "opencode");
        assert.equal(event.mode, EXECUTION_MODES.LIVE);
        assert.equal(event.isLive, true);
      }

      assert.ok(events.some(e => e.type === EVENT_TYPES.TOOL_CALL && e.payload.name === "read"));
      assert.ok(events.some(e => e.type === EVENT_TYPES.TOOL_RESULT && e.payload.callId === "oc_call_1"));
      assert.ok(events.some(e => e.type === EVENT_TYPES.MESSAGE && e.payload.text === "OpenCode summary of invariants."));
      assert.equal(events.at(-1).type, EVENT_TYPES.RUN_COMPLETED);
      assert.equal(events.at(-1).payload.ok, true);
    } finally {
      await ws.cleanup();
    }
  });

  test("codex and opencode execute cleanly end-to-end when binaries and credentials are present on PATH", async () => {
    const fakeBinDir = await mkdtemp(join(tmpdir(), "harness-lab-live-e2e-"));
    try {
      const codexBin = join(fakeBinDir, "codex");
      await writeFile(
        codexBin,
        `#!/usr/bin/env node
console.log(JSON.stringify({ type: "item.completed", item: { id: "m1", type: "agent_message", text: "codex-e2e-ok" } }));
`,
        "utf8",
      );
      await chmod(codexBin, 0o755);

      const opencodeBin = join(fakeBinDir, "opencode");
      await writeFile(
        opencodeBin,
        `#!/usr/bin/env node
console.log(JSON.stringify({ type: "text", part: { text: "opencode-e2e-ok" } }));
`,
        "utf8",
      );
      await chmod(opencodeBin, 0o755);

      const testEnv = {
        ...process.env,
        PATH: `${fakeBinDir}:${process.env.PATH ?? ""}`,
        OPENAI_API_KEY: "test-key-present-not-logged",
      };

      const codexResult = await runWithAdapter({
        adapter: "codex",
        task: { fixtureDir: SAMPLE_FIXTURE, prompt: "ping" },
        preflightOptions: { env: testEnv },
        runOptions: { env: testEnv },
      });
      assert.equal(codexResult.ok, true);
      assert.equal(codexResult.preflight.ok, true);
      assert.ok(codexResult.events.some(e => e.type === EVENT_TYPES.MESSAGE && e.payload.text === "codex-e2e-ok"));

      const opencodeResult = await runWithAdapter({
        adapter: "opencode",
        task: { fixtureDir: SAMPLE_FIXTURE, prompt: "ping" },
        preflightOptions: { env: testEnv },
        runOptions: { env: testEnv },
      });
      assert.equal(opencodeResult.ok, true);
      assert.equal(opencodeResult.preflight.ok, true);
      assert.ok(opencodeResult.events.some(e => e.type === EVENT_TYPES.MESSAGE && e.payload.text === "opencode-e2e-ok"));
    } finally {
      await rm(fakeBinDir, { recursive: true, force: true });
    }
  });
});
