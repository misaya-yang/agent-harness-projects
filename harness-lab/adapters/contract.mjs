import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EXECUTION_MODES, VALID_MODES } from "../events.mjs";
import { prepareIsolatedWorkspace } from "../workspace.mjs";

export const REQUIRED_ADAPTER_METHODS = Object.freeze([
  "preflight",
  "prepareWorkspace",
  "run",
  "normalizeEvents",
]);

const SNAPSHOTS_PATH = resolve(import.meta.dirname, "../../ai-agent/scripts/source-snapshots.json");
let cachedSnapshots = null;

/**
 * Load pinned upstream harness metadata from ai-agent/scripts/source-snapshots.json.
 */
export function loadPinnedSnapshots() {
  if (!cachedSnapshots) {
    cachedSnapshots = JSON.parse(readFileSync(SNAPSHOTS_PATH, "utf8"));
  }
  return cachedSnapshots;
}

export function getPinnedSnapshot(slug) {
  const snapshots = loadPinnedSnapshots();
  return snapshots[slug] ?? null;
}

/**
 * Shared HarnessAdapter base class defining the four-method adapter contract:
 *   1. preflight(options)
 *   2. prepareWorkspace(task, options)
 *   3. run(task, workspace, options)
 *   4. normalizeEvents(rawResult, context)
 */
export class HarnessAdapter {
  constructor({
    slug,
    name,
    mode = EXECUTION_MODES.LIVE,
    binary = null,
    requiredEnv = [],
    requiredEnvAny = [],
    description = "",
    pinnedSnapshot = undefined,
  }) {
    if (!slug || typeof slug !== "string") {
      throw new TypeError("HarnessAdapter requires a non-empty string slug");
    }
    if (!VALID_MODES.has(mode)) {
      throw new TypeError(`Invalid adapter mode "${mode}"`);
    }
    this.slug = slug;
    this.name = name || slug;
    this.mode = mode;
    this.isLive = mode === EXECUTION_MODES.LIVE;
    this.binary = binary;
    this.requiredEnv = [...requiredEnv];
    this.requiredEnvAny = [...requiredEnvAny];
    this.description = description;
    this.pinnedSnapshot = pinnedSnapshot !== undefined ? pinnedSnapshot : getPinnedSnapshot(slug);
  }

  // eslint-disable-next-line no-unused-vars
  async preflight(options = {}) {
    throw new Error(`${this.slug}.preflight() must be implemented`);
  }

  async prepareWorkspace(task, options = {}) {
    const fixtureDir = typeof task === "string" ? task : task?.fixtureDir;
    if (!fixtureDir) {
      throw new TypeError(`${this.slug}.prepareWorkspace() requires task.fixtureDir`);
    }
    return prepareIsolatedWorkspace(fixtureDir, {
      ...options,
      adapter: this.slug,
    });
  }

  // eslint-disable-next-line no-unused-vars
  async run(task, workspace, options = {}) {
    throw new Error(`${this.slug}.run() must be implemented`);
  }

  // eslint-disable-next-line no-unused-vars
  normalizeEvents(rawResult, context = {}) {
    throw new Error(`${this.slug}.normalizeEvents() must be implemented`);
  }
}

/**
 * Validate that an object satisfies the HarnessAdapter contract.
 */
export function assertValidAdapter(adapter) {
  if (!adapter || typeof adapter !== "object") {
    throw new TypeError("Adapter must be an object");
  }
  if (typeof adapter.slug !== "string" || !adapter.slug.trim()) {
    throw new TypeError("Adapter must define a non-empty string slug");
  }
  if (!VALID_MODES.has(adapter.mode)) {
    throw new TypeError(`Adapter "${adapter.slug}" has invalid mode "${adapter.mode}"`);
  }
  if (typeof adapter.isLive !== "boolean" || adapter.isLive !== (adapter.mode === EXECUTION_MODES.LIVE)) {
    throw new TypeError(`Adapter "${adapter.slug}" has inconsistent isLive (${adapter.isLive}) for mode "${adapter.mode}"`);
  }
  for (const method of REQUIRED_ADAPTER_METHODS) {
    if (typeof adapter[method] !== "function") {
      throw new TypeError(`Adapter "${adapter.slug}" is missing required method "${method}()"`);
    }
  }
  return adapter;
}

/**
 * Execute a CLI command in a specific working directory and capture stdout, stderr,
 * exitCode, signal, durationMs, and spawn errors cleanly using Node built-ins.
 */
export async function execCliProcess(command, args, options = {}) {
  if (typeof options.spawnProcess === "function") {
    return options.spawnProcess(command, args, options);
  }

  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  const timeoutMs = options.timeoutMs ?? 120_000;

  return new Promise(resolveResult => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const finish = result => {
      if (settled) return;
      settled = true;
      resolveResult({
        command,
        args: [...args],
        cwd: options.cwd ?? process.cwd(),
        startedAt,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        stdout,
        stderr,
        timedOut,
        ...result,
      });
    };

    let child;
    try {
      child = spawn(command, args, {
        cwd: options.cwd,
        env: options.env ?? process.env,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (error) {
      finish({
        exitCode: 127,
        signal: null,
        error: error.message,
      });
      return;
    }

    const timer = timeoutMs > 0
      ? setTimeout(() => {
        timedOut = true;
        child.kill("SIGTERM");
      }, timeoutMs)
      : null;

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", chunk => {
      stdout += chunk;
    });
    child.stderr?.on("data", chunk => {
      stderr += chunk;
    });

    if (options.stdin !== undefined && child.stdin) {
      child.stdin.end(String(options.stdin));
    } else {
      child.stdin?.end();
    }

    child.on("error", error => {
      if (timer) clearTimeout(timer);
      finish({
        exitCode: error.code === "ENOENT" ? 127 : 1,
        signal: null,
        error: error.message,
      });
    });

    child.on("close", (code, signal) => {
      if (timer) clearTimeout(timer);
      finish({
        exitCode: code ?? (timedOut ? 124 : 1),
        signal: signal ?? null,
        error: timedOut ? `Process timed out after ${timeoutMs}ms` : null,
      });
    });
  });
}
