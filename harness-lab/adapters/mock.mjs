import { readdir } from "node:fs/promises";
import { createNormalizedEvent, EVENT_TYPES, EXECUTION_MODES } from "../events.mjs";
import { buildPreflightReport, checkNodeVersion } from "../preflight-checks.mjs";
import { HarnessAdapter } from "./contract.mjs";

/**
 * Offline deterministic mock adapter that requires zero external binaries or API keys.
 * Always marks every normalized event as non-live (`mode: "mock"`, `isLive: false`).
 */
export class MockAdapter extends HarnessAdapter {
  constructor() {
    super({
      slug: "mock",
      name: "Offline Mock Adapter",
      mode: EXECUTION_MODES.MOCK,
      binary: null,
      requiredEnv: [],
      description: "Deterministic offline adapter for testing workflows without upstream binaries or credentials.",
      pinnedSnapshot: null,
    });
  }

  async preflight(options = {}) {
    const checks = [checkNodeVersion(options)];
    return buildPreflightReport(this, checks);
  }

  async run(task, workspace, options = {}) {
    const cwd = typeof workspace === "string" ? workspace : workspace?.path;
    if (!cwd) {
      throw new TypeError("mock.run() requires an isolated workspace");
    }

    const startedAt = new Date().toISOString();
    const startMs = Date.now();
    const prompt = typeof task === "string" ? task : task?.prompt ?? "Inspect workspace";
    const entries = (await readdir(cwd)).sort();

    // Optional hook for tests to simulate a harness mutating its isolated workspace
    if (typeof options.mutateWorkspace === "function") {
      await options.mutateWorkspace(cwd);
    }

    const exitCode = typeof options.exitCode === "number" ? options.exitCode : 0;
    const stderr = options.stderr ? String(options.stderr) : "";
    const completedAt = new Date().toISOString();

    return {
      adapter: this.slug,
      mode: EXECUTION_MODES.MOCK,
      isLive: false,
      cwd,
      prompt,
      entries,
      stdout: `mock: inspected ${entries.length} entries for prompt "${prompt}"`,
      stderr,
      exitCode,
      startedAt,
      completedAt,
      durationMs: Date.now() - startMs,
    };
  }

  normalizeEvents(rawResult, context = {}) {
    const events = [];
    let seq = 0;
    const baseMeta = { nonLive: true, synthetic: true };

    const push = (type, payload, extra = {}) => {
      events.push(
        createNormalizedEvent({
          seq: seq++,
          timestamp: extra.timestamp ?? rawResult?.startedAt ?? new Date().toISOString(),
          adapter: this.slug,
          mode: EXECUTION_MODES.MOCK,
          type,
          payload,
          raw: extra.raw,
          meta: baseMeta,
        }),
      );
    };

    push(EVENT_TYPES.RUN_STARTED, {
      workspaceId: context.workspaceId ?? null,
      taskId: context.taskId ?? null,
      prompt: rawResult?.prompt ?? "",
    });

    push(EVENT_TYPES.TOOL_CALL, {
      callId: "mock_call_1",
      name: "list_workspace",
      input: { path: "." },
    });

    push(EVENT_TYPES.TOOL_RESULT, {
      callId: "mock_call_1",
      name: "list_workspace",
      output: (rawResult?.entries ?? []).join("\n"),
      isError: false,
    });

    if (rawResult?.stdout) {
      push(EVENT_TYPES.STDOUT, { text: String(rawResult.stdout) });
    }

    push(EVENT_TYPES.MESSAGE, {
      role: "assistant",
      text: `[mock] Completed "${rawResult?.prompt ?? ""}" across ${(rawResult?.entries ?? []).length} workspace entries.`,
    });

    if (rawResult?.stderr) {
      for (const line of String(rawResult.stderr).split(/\r?\n/).filter(Boolean)) {
        push(EVENT_TYPES.STDERR, { text: line }, { timestamp: rawResult?.completedAt });
      }
    }

    const exitCode = typeof rawResult?.exitCode === "number" ? rawResult.exitCode : 0;
    push(
      EVENT_TYPES.RUN_COMPLETED,
      {
        exitCode,
        ok: exitCode === 0,
        durationMs: rawResult?.durationMs ?? 0,
      },
      { timestamp: rawResult?.completedAt ?? new Date().toISOString() },
    );

    return events;
  }
}

export function createMockAdapter() {
  return new MockAdapter();
}
