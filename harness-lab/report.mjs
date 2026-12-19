#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { deduplicateRunRecords, parseAndValidateJsonl } from "./src/schema-validator.mjs";
import { generateMarkdownReport } from "./src/report.mjs";

function printUsage(stream = process.stderr) {
  stream.write(
    [
      "Usage: node harness-lab/report.mjs [options] <file1.jsonl> [file2.jsonl ...]",
      "",
      "Options:",
      "  Use - once to read graded JSONL from stdin.",
      "  --k <int>         Horizon k for pass@k and pass^k (default: 3)",
      "  --out <path>      Write Markdown report to file instead of stdout",
      "  --title <text>    Custom report heading",
      "  --validate-only   Validate JSONL files against run-record.schema.json without emitting Markdown",
      "  -h, --help        Show this help message",
      "",
    ].join("\n"),
  );
}

function parseArgs(argv) {
  const options = {
    k: 3,
    out: null,
    title: undefined,
    validateOnly: false,
    help: false,
    files: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--validate-only") {
      options.validateOnly = true;
    } else if (arg === "--k") {
      const next = argv[++i];
      const parsed = Number(next);
      if (!next || !Number.isInteger(parsed) || parsed < 1) {
        throw new Error(`--k requires a positive integer, got: ${next ?? "(missing)"}`);
      }
      options.k = parsed;
    } else if (arg === "--out") {
      const next = argv[++i];
      if (!next) throw new Error("--out requires a file path");
      options.out = next;
    } else if (arg === "--title") {
      const next = argv[++i];
      if (!next) throw new Error("--title requires a string");
      options.title = next;
    } else if (arg !== "-" && arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      options.files.push(arg);
    }
  }

  return options;
}

export function runCli(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    printUsage(process.stderr);
    return 1;
  }

  if (options.help) {
    printUsage(process.stdout);
    return 0;
  }

  if (options.files.length === 0) {
    process.stderr.write("Error: at least one JSONL input file is required.\n");
    printUsage(process.stderr);
    return 1;
  }

  if (options.files.filter(file => file === "-").length > 1) {
    process.stderr.write("Error: stdin (-) may only be read once.\n");
    return 1;
  }

  const allRecords = [];
  const allLocations = [];
  const allErrors = [];
  const sourceLabels = [];

  for (const filePath of options.files) {
    let text;
    try {
      text = readFileSync(filePath === "-" ? 0 : filePath, "utf8");
    } catch (err) {
      process.stderr.write(
        `Error reading "${filePath}": ${err instanceof Error ? err.message : String(err)}\n`,
      );
      return 1;
    }

    const label = filePath === "-" ? "<stdin>" : basename(filePath);
    sourceLabels.push(label);
    const { records, errors } = parseAndValidateJsonl(text, filePath === "-" ? label : filePath, undefined, { locations: allLocations });
    allRecords.push(...records);
    allErrors.push(...errors);
  }

  if (allErrors.length > 0) {
    process.stderr.write(
      `Schema validation failed (${allErrors.length} invalid JSONL line${allErrors.length === 1 ? "" : "s"}):\n`,
    );
    for (const err of allErrors) {
      for (const msg of err.messages) {
        process.stderr.write(`  ${err.source}:${err.line}: ${msg}\n`);
      }
    }
    return 1;
  }

  const { records, errors, duplicateCount } = deduplicateRunRecords(allRecords, allLocations);
  if (errors.length > 0) {
    for (const error of errors) {
      process.stderr.write(`${error.source}:${error.line}: ${error.messages.join("; ")}\n`);
    }
    return 1;
  }
  if (duplicateCount > 0) {
    process.stderr.write(`Ignored ${duplicateCount} duplicate run record${duplicateCount === 1 ? "" : "s"}.\n`);
  }

  if (records.length === 0) {
    process.stderr.write("Error: no JSONL run records found in input files.\n");
    return 1;
  }

  if (options.validateOnly) {
    process.stdout.write(
      `Validated ${records.length} run record${records.length === 1 ? "" : "s"} across ${options.files.length} file${options.files.length === 1 ? "" : "s"}.\n`,
    );
    return 0;
  }

  const markdown = generateMarkdownReport(records, {
    k: options.k,
    title: options.title,
    sources: sourceLabels,
  });

  if (options.out) {
    writeFileSync(options.out, markdown, "utf8");
  } else {
    process.stdout.write(markdown);
  }

  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = runCli();
}
