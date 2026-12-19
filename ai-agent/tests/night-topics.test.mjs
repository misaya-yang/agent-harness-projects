import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

async function topic(name) {
  const path = fileURLToPath(new URL(`../src/topics/${name}.ts`, import.meta.url));
  // Register chapter callbacks without launching the browser reader.
  globalThis.document = { readyState: "loading", addEventListener() {} };
  try {
    return (await runnerImport(path, { configFile: false, logLevel: "error" })).module;
  } finally {
    delete globalThis.document;
  }
}
const { labs } = await topic("multi-agent");
const { approvalCalc, discloseCalc, stepsCalc } = await topic("personal-labs");
const calculate = (id, variables) => labs.find(item => item.id === id).compute(variables).outputs;

it("preserves the aggregate report gain while exposing all possible paired regressions", () => {
  for (let both = 5; both <= 11; both++) {
    const result = calculate("#ma-paired", { both });
    assert.equal(result.net, "+3 份");
    assert.equal(result.lost, `${11 - both} 份`);
    assert.equal(result.gained, `${14 - both} 份`);
  }
});

it("counts all six pairs of writers at a shared file and detects unanimous voting blind spots", () => {
  const writes = { n: 4, k: 5, m: 200 };
  assert.equal(calculate("#ma-conflict", { ...writes, h: 0 }).pairs, "0.72");
  assert.equal(calculate("#ma-conflict", { ...writes, h: 1 }).pairs, "6");
  assert.equal(calculate("#ma-vote", { n: 5, p: .7, rho: 1 }).corr, "70%");
  assert.equal(calculate("#ma-vote", { n: 5, p: .5, rho: .4 }).neff, "不唯一");
});

it("checks the recipient, object version and receipt before permitting a simulated photo send", () => {
  for (const group of [0, 1]) for (const replaced of [0, 1]) for (const unknown of [0, 1]) {
    const { outputs } = approvalCalc({ group, replaced, unknown });
    assert.equal(outputs.count, `${group + replaced} 项`);
    assert.equal(outputs.action, unknown ? "查原回执" : group || replaced ? "重新确认" : "可提交一次");
  }
});

it("does not disclose a colleague's illness for scheduling and counts the final verification screen", () => {
  for (const to of [0, 1, 2, 3]) assert.equal(discloseCalc({ to, colleague: 1 }).outputs.block, "1 条");
  const defaultRun = { n: 30, p: 97, recover: 60, res: 0 };
  assert.equal(stepsCalc({ ...defaultRun, verify: 0 }).outputs.total, "77.5k");
  assert.equal(stepsCalc({ ...defaultRun, verify: 1 }).outputs.total, "82.4k");
});
