import {
  passAtK,
  passHatK,
  comparePairedOutcomes,
} from "../../ai-agent/src/modules/eval-stats.mjs";
import { validateRunRecord } from "./schema-validator.mjs";

const MODE_ORDER = ["live", "replay", "mock"];

function mean(values) {
  if (!values.length) return NaN;
  return values.reduce((sum, x) => sum + x, 0) / values.length;
}

function median(values) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function fmtNum(x, digits = 1) {
  return Number.isFinite(x) ? x.toFixed(digits) : "—";
}

function fmtPct(x, digits = 1) {
  return Number.isFinite(x) ? `${(x * 100).toFixed(digits)}%` : "—";
}

function fmtPval(p) {
  if (!Number.isFinite(p)) return "—";
  return p < 0.001 ? "< 0.001" : p.toFixed(3);
}

function sortModes(modes) {
  return [...modes].sort((a, b) => {
    const ia = MODE_ORDER.indexOf(a);
    const ib = MODE_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

function summarizeHarness(harness, records, k) {
  const runs = records.length;
  const successes = records.filter((r) => r.success).length;
  const successRate = successes / runs;

  const byTask = new Map();
  for (const r of records) {
    let entry = byTask.get(r.task_id);
    if (!entry) {
      entry = { total: 0, successes: 0 };
      byTask.set(r.task_id, entry);
    }
    entry.total++;
    if (r.success) entry.successes++;
  }

  const taskProbs = [...byTask.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, entry]) => entry.successes / entry.total);

  const steps = records.map((r) => r.steps);
  const durations = records.map((r) => r.duration_ms);
  const retries = records.map((r) => r.failure_recovery.retries);
  const duplicatePayouts = records.reduce(
    (sum, r) => sum + r.failure_recovery.duplicate_payouts,
    0,
  );
  const recoveredCount = records.filter((r) => r.failure_recovery.recovered).length;

  return {
    harness,
    runs,
    tasks: byTask.size,
    successes,
    successRate,
    passAtK: passAtK(taskProbs, k),
    passHatK: passHatK(taskProbs, k),
    medianSteps: median(steps),
    meanSteps: mean(steps),
    medianDurationMs: median(durations),
    meanDurationMs: mean(durations),
    totalRetries: retries.reduce((sum, x) => sum + x, 0),
    meanRetries: mean(retries),
    duplicatePayouts,
    recoveredCount,
    recoveredRate: recoveredCount / runs,
    byTask,
  };
}

function buildPairedComparisons(harnessSummaries) {
  const pairs = [];
  for (let i = 0; i < harnessSummaries.length; i++) {
    for (let j = i + 1; j < harnessSummaries.length; j++) {
      const a = harnessSummaries[i];
      const b = harnessSummaries[j];
      const sharedTasks = [...a.byTask.keys()]
        .filter((taskId) => b.byTask.has(taskId))
        .sort((x, y) => x.localeCompare(y));
      if (!sharedTasks.length) continue;

      const outcomes = sharedTasks.map((taskId) => {
        const ta = a.byTask.get(taskId);
        const tb = b.byTask.get(taskId);
        return {
          aPassed: ta.successes / ta.total >= 0.5,
          bPassed: tb.successes / tb.total >= 0.5,
        };
      });

      const stats = comparePairedOutcomes(outcomes);
      pairs.push({
        harnessA: a.harness,
        harnessB: b.harness,
        sharedTasks,
        stats,
      });
    }
  }
  return pairs;
}

/**
 * Analyze validated run records partitioned strictly by execution_mode.
 * @param {object[]} records
 * @param {{ k?: number }} [options]
 */
export function analyzeRunRecords(records, options = {}) {
  const k = options.k ?? 3;
  if (!Number.isInteger(k) || k < 1) {
    throw new Error(`Invalid k value: ${k}. Expected a positive integer.`);
  }
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("Cannot generate report from an empty record list.");
  }

  for (let i = 0; i < records.length; i++) {
    const check = validateRunRecord(records[i]);
    if (!check.valid) {
      throw new Error(
        `Record at index ${i} failed schema validation: ${check.errors.join("; ")}`,
      );
    }
  }

  const byMode = new Map();
  for (const record of records) {
    const mode = record.execution_mode;
    if (!byMode.has(mode)) byMode.set(mode, []);
    byMode.get(mode).push(record);
  }

  const executionModes = sortModes(byMode.keys());
  const mixedProvenance = executionModes.length > 1;

  const groups = executionModes.map((mode) => {
    const modeRecords = byMode.get(mode);
    const byHarness = new Map();
    for (const record of modeRecords) {
      if (!byHarness.has(record.harness)) byHarness.set(record.harness, []);
      byHarness.get(record.harness).push(record);
    }

    const harnessNames = [...byHarness.keys()].sort((a, b) => a.localeCompare(b));
    const harnesses = harnessNames.map((name) =>
      summarizeHarness(name, byHarness.get(name), k),
    );
    const pairedComparisons = buildPairedComparisons(harnesses);
    const provenanceNotes = [
      ...new Set(modeRecords.map((r) => r.provenance_note)),
    ].sort((a, b) => a.localeCompare(b));

    return {
      executionMode: mode,
      isLive: mode === "live",
      recordCount: modeRecords.length,
      provenanceNotes,
      harnesses,
      pairedComparisons,
    };
  });

  return {
    k,
    totalRecords: records.length,
    executionModes,
    mixedProvenance,
    groups,
  };
}

function renderProvenanceBanner(analysis) {
  const modesList = analysis.executionModes.join(", ");
  if (analysis.mixedProvenance) {
    return [
      "> [!CAUTION]",
      `> **MIXED PROVENANCE WARNING** — Execution modes present: \`${modesList}\`.`,
      "> Unlabeled cross-mode aggregation and cross-mode paired comparisons are **blocked**.",
      "> All metrics below are strictly partitioned by `execution_mode` so `live` results are never merged with `replay` or `mock` runs.",
    ].join("\n");
  }

  const mode = analysis.executionModes[0];
  if (mode === "live") {
    return [
      "> [!NOTE]",
      `> **PROVENANCE: LIVE (\`live\`)** — Execution modes present: \`${modesList}\`.`,
      "> All records in this report were logged under `live` execution mode.",
    ].join("\n");
  }

  return [
    "> [!WARNING]",
    `> **PROVENANCE: NON-LIVE (${mode})** — Execution modes present: \`${modesList}\`.`,
    `> These results were produced in \`${mode}\` mode and must not be interpreted as live production or live LLM benchmark measurements.`,
  ].join("\n");
}

/**
 * Render a git-diffable Markdown report with a mandatory top-level provenance banner.
 * @param {object[]} records
 * @param {{ k?: number, title?: string, sources?: string[] }} [options]
 * @returns {string}
 */
export function generateMarkdownReport(records, options = {}) {
  const analysis = analyzeRunRecords(records, { k: options.k ?? 3 });
  const title = options.title ?? "Agent Harness Evaluation Report";
  const sources = options.sources ?? [];

  const lines = [];
  lines.push(`# ${title}`);
  lines.push("");
  lines.push(renderProvenanceBanner(analysis));
  lines.push("");

  const metaItems = [
    `- **Execution modes present**: ${analysis.executionModes.map((m) => `\`${m}\``).join(", ")}`,
    `- **Total validated records**: ${analysis.totalRecords}`,
    `- **pass@k / pass^k horizon**: \`k = ${analysis.k}\``,
  ];
  if (sources.length > 0) {
    metaItems.push(`- **Input sources**: ${sources.map((s) => `\`${s}\``).join(", ")}`);
  }
  lines.push(...metaItems);
  lines.push("");

  for (const group of analysis.groups) {
    const modeTag = group.isLive ? "LIVE" : `NON-LIVE (${group.executionMode})`;
    lines.push(`## Execution Mode: \`${group.executionMode}\` — ${modeTag}`);
    lines.push("");
    lines.push(
      `Records in mode: **${group.recordCount}** | Provenance notes: ${group.provenanceNotes.map((n) => `_${n}_`).join("; ")}`,
    );
    lines.push("");

    lines.push("### Per-Harness Summary");
    lines.push("");
    lines.push(
      `| Harness | Runs | Tasks | Success Rate | pass@${analysis.k} | pass^${analysis.k} | Median / Mean Steps | Median / Mean Duration (ms) | Retries (Total / Mean) | Duplicate Payouts | Recovered Rate |`,
    );
    lines.push(
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    );

    for (const h of group.harnesses) {
      lines.push(
        `| \`${h.harness}\` | ${h.runs} | ${h.tasks} | ${fmtPct(h.successRate)} (${h.successes}/${h.runs}) | ${fmtPct(h.passAtK)} | ${fmtPct(h.passHatK)} | ${fmtNum(h.medianSteps, 1)} / ${fmtNum(h.meanSteps, 1)} | ${fmtNum(h.medianDurationMs, 1)} / ${fmtNum(h.meanDurationMs, 1)} | ${h.totalRetries} / ${fmtNum(h.meanRetries, 2)} | ${h.duplicatePayouts} | ${fmtPct(h.recoveredRate)} (${h.recoveredCount}/${h.runs}) |`,
      );
    }
    lines.push("");

    lines.push("### Paired Comparisons (Same `execution_mode`, Overlapping `task_id`)");
    lines.push("");
    if (group.pairedComparisons.length === 0) {
      lines.push(
        "_No overlapping `task_id` runs shared by two harnesses within this `execution_mode`._",
      );
      lines.push("");
    } else {
      lines.push(
        "| Harness A | Harness B | Shared Tasks (n) | Both Pass | A Only (b) | B Only (c) | Neither | Delta (B - A) | Test Method | Paired p-value |",
      );
      lines.push(
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |",
      );
      for (const pair of group.pairedComparisons) {
        const s = pair.stats;
        const m = s.b + s.c;
        const method =
          m === 0
            ? "No discordant pairs"
            : s.exact
              ? "Exact binomial (two-sided)"
              : "McNemar normal approx";
        const deltaStr = `${s.delta >= 0 ? "+" : ""}${fmtPct(s.delta, 1)}`;
        const pStr = m === 0 ? "—" : fmtPval(s.pP);
        lines.push(
          `| \`${pair.harnessA}\` | \`${pair.harnessB}\` | ${s.n} | ${s.both} | ${s.b} | ${s.c} | ${s.neither} | ${deltaStr} | ${method} | ${pStr} |`,
        );
      }
      lines.push("");
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}
