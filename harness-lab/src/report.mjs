import {
  comparePairedOutcomes,
} from "../../ai-agent/src/modules/eval-stats.mjs";
import { deduplicateRunRecords, validateRunRecord } from "./schema-validator.mjs";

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

// Probability that all k selected attempts are drawn from c of n attempts.
function sampleAll(c, n, k) {
  if (c < k) return 0;
  let prob = 1;
  for (let i = 0; i < k; i++) prob *= (c - i) / (n - i);
  return prob;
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

  const eligibleTasks = [...byTask.values()].filter(task => task.total >= k);
  const completeCoverage = eligibleTasks.length === byTask.size;
  const steps = records.map(r => r.steps).filter(v => v !== null);
  const durations = records.map(r => r.duration_ms).filter(v => v !== null);
  const measuredRecovery = records.map(r => r.failure_recovery).filter(v => v !== null);
  const retries = measuredRecovery.map(recovery => recovery.retries);
  const duplicatePayouts = measuredRecovery.reduce((sum, recovery) => sum + recovery.duplicate_payouts, 0);
  const recoveredCount = measuredRecovery.filter(recovery => recovery.recovered).length;

  return {
    harness,
    runs,
    tasks: byTask.size,
    successes,
    successRate,
    eligibleTaskCount: eligibleTasks.length,
    passAtK: completeCoverage
      ? mean(eligibleTasks.map(({ total, successes }) => 1 - sampleAll(total - successes, total, k)))
      : NaN,
    passHatK: completeCoverage
      ? mean(eligibleTasks.map(({ total, successes }) => sampleAll(successes, total, k)))
      : NaN,
    measuredSteps: steps.length,
    measuredDurations: durations.length,
    measuredRecovery: measuredRecovery.length,
    medianSteps: median(steps),
    meanSteps: mean(steps),
    medianDurationMs: median(durations),
    meanDurationMs: mean(durations),
    totalRetries: retries.reduce((sum, x) => sum + x, 0),
    meanRetries: mean(retries),
    duplicatePayouts,
    recoveredCount,
    recoveredRate: recoveredCount / measuredRecovery.length,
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
        .filter(taskId => a.byTask.get(taskId).total === b.byTask.get(taskId)?.total)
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

  const deduplicated = deduplicateRunRecords(records);
  if (deduplicated.errors.length > 0) {
    throw new Error(deduplicated.errors.flatMap(error => error.messages).join("; "));
  }
  const unique = deduplicated.records;
  const byMode = new Map();
  for (const record of unique) {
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
    totalRecords: unique.length,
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
    `- **pass@k / pass^k horizon**: \`k = ${analysis.k}\` (random k-subsets; N/A if any task has too few attempts)`,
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
      `| Harness | Runs | Tasks | Success Rate | pass@${analysis.k} | pass^${analysis.k} | k-eligible tasks | Median / Mean Steps | Median / Mean Duration (ms) | Retries (Total / Mean) | Duplicate Payouts | Recovered Rate |`,
    );
    lines.push(
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    );

    for (const h of group.harnesses) {
      const steps = h.measuredSteps ? `${fmtNum(h.medianSteps)} / ${fmtNum(h.meanSteps)} (n=${h.measuredSteps})` : "—";
      const duration = h.measuredDurations ? `${fmtNum(h.medianDurationMs)} / ${fmtNum(h.meanDurationMs)} (n=${h.measuredDurations})` : "—";
      const retries = h.measuredRecovery ? `${h.totalRetries} / ${fmtNum(h.meanRetries, 2)}` : "—";
      const duplicates = h.measuredRecovery ? h.duplicatePayouts : "—";
      const recovery = h.measuredRecovery ? `${fmtPct(h.recoveredRate)} (${h.recoveredCount}/${h.measuredRecovery})` : "—";
      const atK = Number.isFinite(h.passAtK) ? fmtPct(h.passAtK) : "N/A";
      const hatK = Number.isFinite(h.passHatK) ? fmtPct(h.passHatK) : "N/A";
      lines.push(
        `| \`${h.harness}\` | ${h.runs} | ${h.tasks} | ${fmtPct(h.successRate)} (${h.successes}/${h.runs}) | ${atK} | ${hatK} | ${h.eligibleTaskCount}/${h.tasks} | ${steps} | ${duration} | ${retries} | ${duplicates} | ${recovery} |`,
      );
    }
    lines.push("");

    lines.push("### Paired Comparisons (Same `execution_mode`, `task_id`, and Attempt Count)");
    lines.push("");
    if (group.pairedComparisons.length === 0) {
      lines.push(
        "_No shared tasks with equal attempt counts for two harnesses within this execution mode._",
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
