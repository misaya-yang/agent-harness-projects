#!/usr/bin/env node
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defaultRegistry } from "./adapters/registry.mjs";
import { formatPreflightReport } from "./preflight.mjs";
import { compareAdapters } from "./runner.mjs";

const DEFAULT_FIXTURE = resolve(import.meta.dirname, "fixtures/sample-task");

function printUsage(stream) {
  stream.write(
    [
      "Usage:",
      "  node harness-lab/cli.mjs list",
      "  node harness-lab/cli.mjs run --adapter <slug[,slug]> [--fixture <dir>] [--prompt <text>] [--trace <path>] [--json]",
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

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--adapter" || arg === "-a") {
      const value = rest[++i];
      if (!value) {
        io.stderr.write("Error: Missing value for --adapter\n");
        return 2;
      }
      adapters.push(...value.split(",").map(s => s.trim()).filter(Boolean));
    } else if (arg === "--fixture") {
      fixtureDir = resolve(rest[++i] ?? "");
    } else if (arg === "--prompt") {
      prompt = rest[++i] ?? "";
    } else if (arg === "--trace") {
      tracePath = rest[++i];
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

  const results = await compareAdapters({
    adapters,
    task: {
      id: "cli-task",
      fixtureDir,
      prompt,
      tracePath,
    },
  });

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
