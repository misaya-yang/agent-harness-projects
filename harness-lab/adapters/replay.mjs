import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createNormalizedEvent, EVENT_TYPES, EXECUTION_MODES, VALID_EVENT_TYPES } from "../events.mjs";
import { buildPreflightReport, checkNodeVersion } from "../preflight-checks.mjs";
import { HarnessAdapter } from "./contract.mjs";

export const DEFAULT_REPLAY_TRACE = resolve(import.meta.dirname, "../fixtures/sample-replay.jsonl");

/**
 * Offline replay adapter that plays back recorded JSON or JSONL traces.
 * Always marks every normalized event as non-live (`mode: "replay"`, `isLive: false`),
 * even if the recorded trace originally came from a live harness run.
 */
export class ReplayAdapter extends HarnessAdapter {
  constructor(options = {}) {
    super({
      slug: "replay",
      name: "Offline Replay Adapter",
      mode: EXECUTION_MODES.REPLAY,
      binary: null,
      requiredEnv: [],
      description: "Offline adapter that replays recorded JSON/JSONL traces with explicit non-live mode tags.",
      pinnedSnapshot: null,
    });
    this.defaultTracePath = options.tracePath ?? DEFAULT_REPLAY_TRACE;
  }

  async preflight(options = {}) {
    const tracePath = resolve(options.tracePath ?? this.defaultTracePath);
    const traceExists = existsSync(tracePath);
    const checks = [
      checkNodeVersion(options),
      {
        id: "replay:trace",
        label: "Replay trace file",
        tracePath,
        ok: traceExists,
        hint: traceExists
          ? null
          : `Provide an existing JSON/JSONL trace via \`--trace <path>\` (default: ${DEFAULT_REPLAY_TRACE}).`,
      },
    ];
    return buildPreflightReport(this, checks);
  }

  async run(task, workspace, options = {}) {
    const cwd = typeof workspace === "string" ? workspace : workspace?.path;
    if (!cwd) {
      throw new TypeError("replay.run() requires an isolated workspace");
    }

    const startedAt = new Date().toISOString();
    const startMs = Date.now();
    const tracePath = resolve(options.tracePath ?? task?.tracePath ?? this.defaultTracePath);
    const content = await readFile(tracePath, "utf8");

    let records = [];
    const trimmed = content.trim();
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          records = parsed;
        } else if (Array.isArray(parsed.events)) {
          records = parsed.events;
        } else {
          records = [parsed];
        }
      } catch {
        // Fall through to JSONL parsing
        records = trimmed
          .split(/\r?\n/)
          .filter(line => line.trim().length > 0)
          .map(line => JSON.parse(line));
      }
    }

    const completedAt = new Date().toISOString();
    return {
      adapter: this.slug,
      mode: EXECUTION_MODES.REPLAY,
      isLive: false,
      tracePath,
      cwd,
      startedAt,
      completedAt,
      durationMs: Date.now() - startMs,
      records,
      exitCode: 0,
      stderr: "",
    };
  }

  normalizeEvents(rawResult, context = {}) {
    const events = [];
    let seq = 0;
    const baseMeta = {
      nonLive: true,
      tracePath: rawResult?.tracePath ?? null,
    };

    const push = (type, payload, extra = {}) => {
      events.push(
        createNormalizedEvent({
          seq: seq++,
          timestamp: extra.timestamp ?? rawResult?.startedAt ?? new Date().toISOString(),
          adapter: this.slug,
          mode: EXECUTION_MODES.REPLAY, // Never trust trace mode; never impersonate live
          type,
          payload,
          raw: extra.raw,
          meta: {
            ...baseMeta,
            ...(extra.meta ?? {}),
          },
        }),
      );
    };

    push(EVENT_TYPES.RUN_STARTED, {
      workspaceId: context.workspaceId ?? null,
      taskId: context.taskId ?? null,
      tracePath: rawResult?.tracePath ?? null,
    });

    let sawCompleted = false;
    let recordedExitCode = rawResult?.exitCode ?? 0;

    for (const record of rawResult?.records ?? []) {
      const eventType = VALID_EVENT_TYPES.has(record?.type) ? record.type : EVENT_TYPES.STDOUT;
      const replayedFrom = record?.adapter ?? null;
      const payload = record?.payload && typeof record.payload === "object"
        ? { ...record.payload }
        : { text: record?.text ?? JSON.stringify(record) };

      if (eventType === EVENT_TYPES.RUN_COMPLETED) {
        sawCompleted = true;
        if (typeof payload.exitCode === "number") {
          recordedExitCode = payload.exitCode;
        }
      }

      push(eventType, payload, {
        timestamp: record?.timestamp ?? rawResult?.completedAt,
        raw: record,
        meta: replayedFrom ? { replayedFrom } : {},
      });
    }

    if (!sawCompleted) {
      push(
        EVENT_TYPES.RUN_COMPLETED,
        {
          exitCode: recordedExitCode,
          ok: recordedExitCode === 0,
          durationMs: rawResult?.durationMs ?? 0,
        },
        { timestamp: rawResult?.completedAt ?? new Date().toISOString() },
      );
    }

    return events;
  }
}

export function createReplayAdapter(options = {}) {
  return new ReplayAdapter(options);
}
