#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { defaultRegistry } from "./adapters/registry.mjs";
import { checkNodeVersion } from "./preflight-checks.mjs";

/**
 * Run preflight validation for one or more registered adapters.
 * Never prints or returns secret values from API key environment variables.
 */
export async function runPreflight(options = {}) {
  const registry = options.registry ?? defaultRegistry;
  const requested = Array.isArray(options.adapters) && options.adapters.length > 0
    ? options.adapters
    : registry.slugs();

  const nodeCheck = checkNodeVersion(options);
  const reports = [];

  for (const slug of requested) {
    const adapter = registry.get(slug);
    const report = await adapter.preflight(options);
    reports.push(report);
  }

  const ok = nodeCheck.ok && reports.every(report => report.ok);
  return {
    ok,
    node: nodeCheck,
    adapters: reports,
  };
}

export function formatPreflightReport(summary) {
  const lines = [];
  lines.push("Harness Lab Preflight");
  lines.push("=====================");
  lines.push(
    `[${summary.node.ok ? "PASS" : "FAIL"}] ${summary.node.label} (detected ${summary.node.actual})`,
  );
  if (!summary.node.ok && summary.node.hint) {
    lines.push(`       Hint: ${summary.node.hint}`);
  }

  for (const report of summary.adapters) {
    const modeTag = report.isLive ? "live" : `non-live:${report.mode}`;
    lines.push("");
    lines.push(`[${report.ok ? "PASS" : "FAIL"}] adapter "${report.adapter}" (${modeTag})`);
    for (const check of report.checks) {
      const detail = check.resolvedPath
        ? ` (${check.resolvedPath})`
        : check.actual
          ? ` (${check.actual})`
          : check.status
            ? ` (${check.status})`
            : "";
      lines.push(`  - [${check.ok ? "PASS" : "FAIL"}] ${check.label}${detail}`);
      if (!check.ok && check.hint) {
        lines.push(`    Hint: ${check.hint}`);
      }
    }
  }

  lines.push("");
  lines.push(`Overall preflight: ${summary.ok ? "PASS" : "FAIL"}`);
  return lines.join("\n");
}

function parseCliArgs(argv) {
  const adapters = [];
  let json = false;
  let tracePath;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") {
      json = true;
    } else if (arg === "--adapter" || arg === "-a") {
      const value = argv[++i];
      if (!value) throw new Error("Missing value for --adapter");
      adapters.push(...value.split(",").map(s => s.trim()).filter(Boolean));
    } else if (arg.startsWith("--adapter=")) {
      const value = arg.slice("--adapter=".length);
      adapters.push(...value.split(",").map(s => s.trim()).filter(Boolean));
    } else if (arg === "--trace") {
      tracePath = argv[++i];
      if (!tracePath) throw new Error("Missing value for --trace");
    } else if (arg === "--help" || arg === "-h") {
      return { help: true };
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { adapters, json, tracePath, help: false };
}

export async function main(argv = process.argv.slice(2), io = { stdout: process.stdout, stderr: process.stderr }) {
  let parsed;
  try {
    parsed = parseCliArgs(argv);
  } catch (error) {
    io.stderr.write(`Error: ${error.message}\n`);
    return 2;
  }

  if (parsed.help) {
    io.stdout.write(
      "Usage: node harness-lab/preflight.mjs [--adapter codex,opencode,replay,mock] [--trace path] [--json]\n",
    );
    return 0;
  }

  try {
    const summary = await runPreflight({
      adapters: parsed.adapters,
      tracePath: parsed.tracePath,
    });
    if (parsed.json) {
      io.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    } else {
      io.stdout.write(`${formatPreflightReport(summary)}\n`);
    }
    return summary.ok ? 0 : 1;
  } catch (error) {
    io.stderr.write(`Preflight error: ${error.message}\n`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const exitCode = await main();
  process.exitCode = exitCode;
}
