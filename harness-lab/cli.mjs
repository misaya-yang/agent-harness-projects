#!/usr/bin/env node
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defaultRegistry } from "./adapters/registry.mjs";
import { formatPreflightReport } from "./preflight.mjs";
import { compareAdapters } from "./runner.mjs";
import { loadScoredTask, scoreRun } from "./task.mjs";

const DEFAULT_FIXTURE = resolve(import.meta.dirname, "fixtures/sample-task");

function printUsage(stream) {
  stream.write(
    [
      "Usage:",
      "  node harness-lab/cli.mjs list",
      "  node harness-lab/cli.mjs run --adapter <slug[,slug]> [--fixture <dir>] [--prompt <text>] [--trace <path>] [--json]",
      "  node harness-lab/cli.mjs run --adapter <slug[,slug]> --task <descriptor.json> --run-records",
      "",
      "Examples:",
      "  node harness-lab/cli.mjs run --adapter mock",
      "  node harness-lab/cli.mjs run --adapter replay --json",
      "  node harness-lab/cli.mjs run --adapter codex,opencode --fixture harness-lab/fixtures/sample-task --prompt \"Inspect notes.txt\"",
      "",
    ].join("\n"),
  );
}

export async function main(argv = process.argv.slice(2), io = { stdout: process.stdout, stderr: process.stderr }) {
  const [command, ...rest] = argv;
  if (!command || command === "--help" || command === "-h") {
    printUsage(io.stdout);
    return 0;
  }

  if (command === "list") {
    for (const adapter of defaultRegistry.list()) {
      const modeTag = adapter.isLive ? "live" : `non-live:${adapter.mode}`;
      const pin = adapter.pinnedSnapshot ? ` @ ${adapter.pinnedSnapshot.sha.slice(0, 10)}` : "";
      io.stdout.write(`${adapter.slug}\t[${modeTag}]${pin}\t${adapter.description}\n`);
    }
    return 0;
  }

  if (command !== "run") {
    io.stderr.write(`Unknown command "${command}". Use "list" or "run".\n`);
    return 2;
  }

  const adapters = [];
  let fixtureDir = DEFAULT_FIXTURE;
  let prompt = "Inspect notes.txt and summarize the three harness invariants.";
  let tracePath;
  let json = false;
  let taskPath;
  let runRecords = false;
  let looseTaskOptions = false;

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--adapter" || arg === "-a") {
      const value = rest[++i];
      if (!value) {
        io.stderr.write("Error: Missing value for --adapter\n");
        return 2;
      }
      adapters.push(...value.split(",").map(s => s.trim()).filter(Boolean));
    } else if (["--fixture", "--prompt", "--trace", "--task"].includes(arg)) {
      const value = rest[++i];
      if (!value || value.startsWith("--")) {
        io.stderr.write(`Error: Missing value for ${arg}\n`);
        return 2;
      }
      if (arg === "--task") {
        taskPath = value;
      } else {
        looseTaskOptions = true;
        if (arg === "--fixture") fixtureDir = resolve(value);
        if (arg === "--prompt") prompt = value;
        if (arg === "--trace") tracePath = value;
      }
    } else if (arg === "--run-records") {
      runRecords = true;
    } else if (arg === "--json") {
      json = true;
    } else {
      io.stderr.write(`Error: Unknown option "${arg}"\n`);
      return 2;
    }
  }

  if (adapters.length === 0) {
    adapters.push("mock");
  }

  if (runRecords !== Boolean(taskPath) || (runRecords && (json || looseTaskOptions))) {
    io.stderr.write("Error: Use --task <descriptor.json> with --run-records, not with --json, --fixture, --prompt, or --trace.\n");
    return 2;
  }

  let scoredTask;
  let results;
  try {
    if (runRecords) scoredTask = await loadScoredTask(taskPath);
    // Do not give the adapter access to the grader's expected answer.
    const task = scoredTask
      ? { id: scoredTask.id, fixtureDir: scoredTask.fixtureDir, prompt: scoredTask.prompt, tracePath: scoredTask.tracePath }
      : { id: "cli-task", fixtureDir, prompt, tracePath };
    results = await compareAdapters({ adapters, task });
  } catch (error) {
    io.stderr.write(`Harness run failed: ${error.message}\n`);
    return 1;
  }

  if (runRecords) {
    let allPassed = true;
    for (const result of results) {
      if (!result.preflight.ok) {
        allPassed = false;
        io.stderr.write(`${result.adapter} preflight failed: ${result.preflight.hints.join("; ")}\n`);
        continue;
      }
      const record = scoreRun(scoredTask, result);
      io.stdout.write(`${JSON.stringify(record)}\n`);
      allPassed &&= record.success;
    }
    return allPassed ? 0 : 1;
  }

  if (json) {
    io.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
  } else {
    for (const result of results) {
      const modeTag = result.isLive ? "live" : `non-live:${result.mode}`;
      io.stdout.write(`\n=== Adapter: ${result.adapter} (${modeTag}) ===\n`);
      if (!result.preflight.ok) {
        io.stdout.write(`${formatPreflightReport({ ok: false, node: result.preflight.checks[0], adapters: [result.preflight] })}\n`);
        continue;
      }
      for (const event of result.events) {
        io.stdout.write(
          `[${event.seq}] (${event.mode}) ${event.type}: ${JSON.stringify(event.payload)}\n`,
        );
      }
    }
  }

  return results.every(r => r.ok) ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const exitCode = await main();
  process.exitCode = exitCode;
}
