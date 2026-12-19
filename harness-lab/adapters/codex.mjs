import { createNormalizedEvent, EVENT_TYPES, EXECUTION_MODES } from "../events.mjs";
import {
  buildPreflightReport,
  checkBinary,
  checkCredentials,
  checkNodeVersion,
} from "../preflight-checks.mjs";
import { execCliProcess, HarnessAdapter } from "./contract.mjs";

/**
 * Live Codex CLI adapter invoking `codex exec --json` and parsing JSONL output
 * as documented in ai-agent/docs/codex-course.md:L48.
 */
export class CodexAdapter extends HarnessAdapter {
  constructor(options = {}) {
    super({
      slug: "codex",
      name: "Codex CLI",
      mode: EXECUTION_MODES.LIVE,
      binary: options.binary ?? "codex",
      requiredEnv: options.requiredEnv ?? ["OPENAI_API_KEY"],
      description: "Live adapter for OpenAI Codex CLI via `codex exec --json` JSONL stream.",
    });
  }

  async preflight(options = {}) {
    const binary = options.binary ?? this.binary;
    const checks = [
      checkNodeVersion(options),
      checkBinary(binary, {
        ...options,
        installHint:
          "Install the Codex CLI (`npm i -g @openai/codex`) and ensure `codex` is on PATH, or run offline with `--adapter mock` or `--adapter replay`.",
      }),
      checkBinary("git", {
        ...options,
        installHint: "Install Git; Codex checks for a Git workspace even for temporary fixtures.",
      }),
      ...checkCredentials({ requiredEnv: this.requiredEnv }, options),
    ];
    return buildPreflightReport(this, checks);
  }

  async prepareWorkspace(task, options = {}) {
    const workspace = await super.prepareWorkspace(task, options);
    try {
      // Codex requires a Git working tree by default. Keep that check enabled.
      // Only initialize a new repository inside this run's temporary copy.
      const git = await execCliProcess("git", ["init", "--quiet", "--template="], {
        cwd: workspace.path,
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
        timeoutMs: 10_000,
      });
      if (git.exitCode !== 0 || git.error || git.timedOut) {
        throw new Error("Could not initialize the temporary Codex Git workspace.");
      }
      return workspace;
    } catch (error) {
      await workspace.cleanup();
      throw error;
    }
  }

  buildArgs(task, options = {}) {
    const prompt = typeof task === "string" ? task : task?.prompt ?? "";
    const args = ["exec", "--json"];
    if (options.model ?? task?.model) {
      args.push("--model", String(options.model ?? task.model));
    }
    if (Array.isArray(options.extraArgs)) {
      args.push(...options.extraArgs.map(String));
    }
    if (prompt) {
      args.push(prompt);
    }
    return args;
  }

  async run(task, workspace, options = {}) {
    const binary = options.binary ?? this.binary;
    const args = this.buildArgs(task, options);
    const cwd = typeof workspace === "string" ? workspace : workspace?.path;
    if (!cwd) {
      throw new TypeError("codex.run() requires an isolated workspace");
    }

    const result = await execCliProcess(binary, args, {
      cwd,
      env: options.env ?? process.env,
      timeoutMs: options.timeoutMs,
      spawnProcess: options.spawnProcess,
    });

    return {
      adapter: this.slug,
      mode: this.mode,
      isLive: this.isLive,
      ...result,
    };
  }

  normalizeEvents(rawResult, context = {}) {
    const events = [];
    let seq = 0;
    const push = (type, payload, extra = {}) => {
      events.push(
        createNormalizedEvent({
          seq: seq++,
          timestamp: extra.timestamp ?? rawResult?.startedAt ?? new Date().toISOString(),
          adapter: this.slug,
          mode: EXECUTION_MODES.LIVE,
          type,
          payload,
          raw: extra.raw,
          meta: extra.meta,
        }),
      );
    };

    push(EVENT_TYPES.RUN_STARTED, {
      command: rawResult?.command ?? this.binary,
      args: rawResult?.args ?? [],
      workspaceId: context.workspaceId ?? null,
      taskId: context.taskId ?? null,
      pinnedSha: this.pinnedSnapshot?.sha ?? null,
    });

    const stdoutLines = String(rawResult?.stdout ?? "")
      .split(/\r?\n/)
      .filter(line => line.trim().length > 0);

    for (const line of stdoutLines) {
      let parsed = null;
      try {
        parsed = JSON.parse(line);
      } catch {
        push(EVENT_TYPES.STDOUT, { text: line }, { raw: line });
        continue;
      }

      const ts = parsed.timestamp ?? rawResult?.completedAt;
      const item = parsed.item;

      if (parsed.type === "error" || parsed.type === "turn.failed") {
        push(
          EVENT_TYPES.ERROR,
          {
            message: parsed.message ?? parsed.error?.message ?? "Codex execution error",
            code: parsed.code ?? null,
          },
          { timestamp: ts, raw: parsed },
        );
      } else if (parsed.type === "item.started" && item) {
        if (item.type === "command_execution" || item.type === "tool_call" || item.type === "mcp_tool_call") {
          push(
            EVENT_TYPES.TOOL_CALL,
            {
              callId: item.id ?? null,
              name: item.tool ?? item.name ?? item.type,
              input: item.command ? { command: item.command } : item.arguments ?? item.input ?? {},
            },
            { timestamp: ts, raw: parsed },
          );
        } else {
          push(EVENT_TYPES.STDOUT, { eventType: parsed.type, itemType: item.type }, { timestamp: ts, raw: parsed });
        }
      } else if (parsed.type === "item.completed" && item) {
        if (item.type === "agent_message" || item.type === "message") {
          push(
            EVENT_TYPES.MESSAGE,
            {
              role: item.role ?? "assistant",
              text: item.text ?? item.content ?? "",
            },
            { timestamp: ts, raw: parsed },
          );
        } else if (
          item.type === "command_execution" ||
          item.type === "tool_call" ||
          item.type === "mcp_tool_call" ||
          item.type === "file_change"
        ) {
          push(
            EVENT_TYPES.TOOL_RESULT,
            {
              callId: item.id ?? null,
              name: item.tool ?? item.name ?? item.type,
              output: item.aggregated_output ?? item.output ?? item.changes ?? "",
              exitCode: item.exit_code ?? null,
              isError: item.status === "failed" || (typeof item.exit_code === "number" && item.exit_code !== 0),
            },
            { timestamp: ts, raw: parsed },
          );
        } else {
          push(EVENT_TYPES.STDOUT, { eventType: parsed.type, itemType: item.type }, { timestamp: ts, raw: parsed });
        }
      } else {
        push(
          EVENT_TYPES.STDOUT,
          {
            eventType: parsed.type ?? "json",
            text: parsed.text ?? parsed.message ?? undefined,
          },
          { timestamp: ts, raw: parsed },
        );
      }
    }

    const stderrLines = String(rawResult?.stderr ?? "")
      .split(/\r?\n/)
      .filter(line => line.trim().length > 0);
    for (const line of stderrLines) {
      push(EVENT_TYPES.STDERR, { text: line }, { timestamp: rawResult?.completedAt, raw: line });
    }

    if (rawResult?.error) {
      push(
        EVENT_TYPES.ERROR,
        { message: String(rawResult.error), timedOut: Boolean(rawResult.timedOut) },
        { timestamp: rawResult?.completedAt },
      );
    }

    const exitCode = typeof rawResult?.exitCode === "number" ? rawResult.exitCode : 1;
    push(
      EVENT_TYPES.RUN_COMPLETED,
      {
        exitCode,
        ok: exitCode === 0 && !rawResult?.error && !rawResult?.timedOut,
        signal: rawResult?.signal ?? null,
        durationMs: rawResult?.durationMs ?? 0,
      },
      { timestamp: rawResult?.completedAt ?? new Date().toISOString() },
    );

    return events;
  }
}

export function createCodexAdapter(options = {}) {
  return new CodexAdapter(options);
}
