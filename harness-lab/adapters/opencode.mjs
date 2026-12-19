import { createNormalizedEvent, EVENT_TYPES, EXECUTION_MODES } from "../events.mjs";
import {
  buildPreflightReport,
  checkBinary,
  checkCredentials,
  checkNodeVersion,
} from "../preflight-checks.mjs";
import { execCliProcess, HarnessAdapter } from "./contract.mjs";

const DEFAULT_OPENCODE_ENV_ANY = [
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "OPENROUTER_API_KEY",
  "OPENCODE_API_KEY",
];

/**
 * Live OpenCode CLI adapter invoking `opencode run` in non-interactive mode
 * as documented in ai-agent/docs/opencode-course.md:L36,L92.
 */
export class OpenCodeAdapter extends HarnessAdapter {
  constructor(options = {}) {
    super({
      slug: "opencode",
      name: "OpenCode CLI",
      mode: EXECUTION_MODES.LIVE,
      binary: options.binary ?? "opencode",
      requiredEnv: options.requiredEnv ?? [],
      requiredEnvAny: options.requiredEnv ? [] : (options.requiredEnvAny ?? DEFAULT_OPENCODE_ENV_ANY),
      description: "Live adapter for OpenCode non-interactive CLI via `opencode run`.",
    });
  }

  async preflight(options = {}) {
    const binary = options.binary ?? this.binary;
    const checks = [
      checkNodeVersion(options),
      checkBinary(binary, {
        ...options,
        installHint:
          "Install the OpenCode CLI and ensure `opencode` is on PATH, or run offline with `--adapter mock` or `--adapter replay`.",
      }),
      ...checkCredentials(
        {
          requiredEnv: this.requiredEnv,
          requiredEnvAny: this.requiredEnvAny,
        },
        options,
      ),
    ];
    return buildPreflightReport(this, checks);
  }

  buildArgs(task, options = {}) {
    const prompt = typeof task === "string" ? task : task?.prompt ?? "";
    const args = ["run"];
    const format = options.format ?? "json";
    if (format) {
      args.push("--format", String(format));
    }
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
      throw new TypeError("opencode.run() requires an isolated workspace");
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

      const ts = parsed.timestamp
        ? (typeof parsed.timestamp === "number" ? new Date(parsed.timestamp).toISOString() : parsed.timestamp)
        : rawResult?.completedAt;
      const part = parsed.part ?? parsed;

      if (parsed.type === "error") {
        push(
          EVENT_TYPES.ERROR,
          {
            message: parsed.error?.message ?? parsed.message ?? "OpenCode execution error",
            code: parsed.error?.code ?? parsed.code ?? null,
          },
          { timestamp: ts, raw: parsed },
        );
      } else if (parsed.type === "text" || parsed.type === "message") {
        push(
          EVENT_TYPES.MESSAGE,
          {
            role: part.role ?? "assistant",
            text: part.text ?? parsed.text ?? "",
          },
          { timestamp: ts, raw: parsed },
        );
      } else if (parsed.type === "tool_use") {
        const state = part.state ?? {};
        push(
          EVENT_TYPES.TOOL_CALL,
          {
            callId: part.callID ?? part.callId ?? part.id ?? null,
            name: part.tool ?? part.name ?? "tool",
            input: state.input ?? part.input ?? {},
          },
          { timestamp: ts, raw: parsed },
        );
        if (state.status === "completed" || state.status === "error" || state.output !== undefined) {
          push(
            EVENT_TYPES.TOOL_RESULT,
            {
              callId: part.callID ?? part.callId ?? part.id ?? null,
              name: part.tool ?? part.name ?? "tool",
              output: state.output ?? state.error ?? "",
              isError: state.status === "error",
            },
            { timestamp: ts, raw: parsed },
          );
        }
      } else if (parsed.type === "tool_result") {
        push(
          EVENT_TYPES.TOOL_RESULT,
          {
            callId: part.callID ?? part.callId ?? part.id ?? null,
            name: part.tool ?? part.name ?? "tool",
            output: part.output ?? parsed.output ?? "",
            isError: Boolean(part.isError ?? parsed.isError),
          },
          { timestamp: ts, raw: parsed },
        );
      } else {
        push(
          EVENT_TYPES.STDOUT,
          {
            eventType: parsed.type ?? "json",
            text: part.text ?? parsed.message ?? undefined,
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

export function createOpenCodeAdapter(options = {}) {
  return new OpenCodeAdapter(options);
}
