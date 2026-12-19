import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

// Vite 解析与页面相同的 TypeScript 导入。只登记启动函数，不在 Node 中构造阅读器。
async function loadTopics(names) {
  const modules = {};
  globalThis.document = { readyState: "loading", addEventListener() {} };
  try {
    for (const name of names) {
      const file = new URL("../src/topics/" + name + ".ts", import.meta.url);
      const { module } = await runnerImport(fileURLToPath(file), { configFile: false, logLevel: "error" });
      modules[name] = module;
    }
    return modules;
  } finally {
    delete globalThis.document;
  }
}
const { context, memory, rag, eval: scoring, tools, harness } =
  await loadTopics(["context", "memory", "rag", "eval", "tools", "harness"]);

function presets(name, id) {
  const html = readFileSync(new URL("../" + name + ".html", import.meta.url), "utf8");
  const start = html.indexOf('id="' + id + '"');
  assert.ok(start > 0, id);
  const block = html.slice(start, html.indexOf("</section>", start));
  return Array.from(block.matchAll(/data-preset='([^']+)'/g), match => JSON.parse(match[1]));
}

it("prices the four timestamp examples against the uncached invoice, including near break-even", () => {
  const cases = presets("context", "cx-cache").filter(v => v.vol === 1 && v.turns);
  assert.deepEqual(cases.map(v => v.turns), [5, 44, 45, 50]);
  for (const v of cases) {
    const { turns: n, tools: t, sys, growth: g } = v;
    const { tokens, read, equiv } = context.cacheCost(t, sys, g, n, v.hit / 100, v.vol);
    const expected = n * 20 + 1.5 * n * (n + 1) / 2;
    assert.equal(tokens, expected);
    assert.equal(read, 12 * (n - 1));
    assert.ok(Math.abs((equiv - tokens) * .003 - ({ 5: -.073725, 44: -.00645, 45: .017775, 50: .155775 })[n]) < 1e-10);
    const result = context.cacheCalc(v);
    assert.match(result.note, n <= 44 ? /少花/ : /多花/);
    assert.equal(parseFloat(result.outputs.read), Math.round(read * 10000 / expected) / 100);
    assert.match(result.outputs.saving, n <= 44 ? /^省 / : /^多花 /);
  }
});

it("reads zero tokens on a cold start and distinguishes probability from token share", () => {
  const one = context.cacheCost(12, 8, 1.5, 1, 1, 0);
  assert.equal(one.read, 0);
  const never = context.cacheCost(12, 8, 1.5, 50, 0, 0);
  assert.equal(never.equiv, 1.25 * never.tokens);
  assert.equal(context.cacheCost(12, 8, 1.5, 50, .7, 1).read, 588 * .7);
  assert.deepEqual(context.cacheCost(0, 8, 1.5, 5, 1, 2), context.cacheCost(0, 8, 1.5, 5, 1, 0));
  const tie = context.cacheCalc({ tools: 5, sys: 8, growth: 1.8, turns: 5, hit: 100, vol: 1 });
  assert.equal(tie.outputs.saving, "持平");
});

it("a new session can copy a derived preference, while deletion follows indirect dependencies", () => {
  const notes = memory.postcardNotes();
  delete notes.A;
  assert.equal(memory.stampSource(notes), "C");
  for (const write of [true, false]) {
    const next = memory.askAgain({ ...notes }, write);
    delete next.B;
    delete next.C;
    assert.equal(memory.stampSource(next), write ? "D" : undefined);
    assert.equal(memory.stampSource(memory.revokeStamp(next)), undefined);
  }
  const clean = memory.revokeStamp(memory.askAgain(notes, true));
  assert.equal(clean.C.stamped, false);
  assert.equal(clean.D.stamped, false);
  assert.deepEqual(memory.revokeStamp(clean), clean);
  assert.equal(memory.stampSource(memory.askAgain(clean, true)), undefined);
});

it("removing only the comparison row leaves the standalone paper claim and no comparisons", () => {
  const source = new Set(["header", "token", "document"]);
  const claims = ["single", "median", "tail", "all"];
  const supported = () => claims.filter(c => rag.checkClaim(c, source).supported);
  assert.deepEqual(supported(), ["single", "median", "tail"]);
  assert.deepEqual(rag.checkClaim("median", source).columns, [1]);
  assert.deepEqual(rag.checkClaim("tail", source).columns, [2]);
  source.delete("token");
  assert.deepEqual(supported(), ["single"]);
  source.delete("header");
  assert.deepEqual(supported(), []);
  assert.deepEqual(rag.checkClaim("single", source).missing, ["header"]);
});

it("two answer sheets can both gain four correct answers yet differ on 4 vs 64 questions", () => {
  const cases = presets("eval", "ev-diff").filter(v => v.n === 200 && [0.02, 0.32].includes(v.d));
  const pairs = cases.map(v => scoring.compare(v.n, v.pa, v.pb, v.d));
  assert.deepEqual(pairs.map(r => [r.c, r.b]), [[4, 0], [34, 30]]);
  assert.equal(pairs[0].pP, .125);
  assert.ok(pairs[1].pP > .6);
  assert.equal(pairs[0].delta, pairs[1].delta);
  for (const n of [50, 120, 310, 2000]) for (const pa of [.3, .51, .95]) for (const pb of [.3, .77, .95]) for (const d of [0, .07, .5]) {
    const r = scoring.compare(n, pa, pb, d);
    const cells = [r.both, r.b, r.c, r.neither];
    assert.ok(cells.every(x => Number.isInteger(x) && x >= 0));
    assert.equal(cells.reduce((a, b) => a + b), n);
    assert.equal(r.both + r.b, Math.round(n * pa));
    assert.equal(r.both + r.c, Math.round(n * pb));
  }
});

it("a slow independent read need not delay testing the edited file", () => {
  const slow = presets("tools", "tl-schedule").filter(v => v.d4 === 5);
  const results = slow.map(v => tools.scheduleCalc(v).outputs);
  assert.deepEqual(results.map(r => [r.total, r.bad]), [["14.2 s", "0"], ["9.5 s", "0"]]);
  assert.equal(results[0].inject, results[1].inject);
  assert.equal(tools.scheduleCalc({ ...slow[1], limit: 1 }).outputs.total, "15.1 s");
});

it("two identical local logs can require different next actions depending on a delivery receipt", () => {
  const cases = presets("harness", "hn-crash").filter(v => v.kind === 2);
  const [inProgress, finished, delivered, stopped] = cases.map(harness.crashCalc);
  assert.equal(inProgress.view, finished.view);
  assert.equal(delivered.view, stopped.view);
  assert.equal(inProgress.outputs.action, finished.outputs.action);
  assert.match(delivered.outputs.action, /不再发送/);
  assert.match(stopped.outputs.action, /重验/);
});

it("accounts for retrieval overhead when every candidate file or a tiny tool list is needed", () => {
  const values = { cand: 10, ftok: 2.5, need: 10, steps: 30, search: .8, mask: 0 };
  const result = context.jitCalc(values);
  assert.match(result.note, /累计输入多了/);
  assert.equal(result.outputs.trips, "+20");
  assert.equal(context.jitCalc({ ...values, need: 20 }).outputs.trips, "+20");
  const toolsResult = tools.selectCalc({ tools: 10, per: 100, deferred: 5, loaded: 4, requests: 5, searches: 10 });
  assert.match(toolsResult.note, /整个会话多用 380%/);
});

it("the no-script bill and paired sheet are drawn from the same examples as the controls", () => {
  for (const [page, result] of [
    ["context", context.cacheCalc({ tools: 12, sys: 8, growth: 1.5, hit: 100, turns: 50, vol: 0 })],
    ["eval", scoring.diffLab({ n: 200, pa: .7, pb: .72, d: .18 })],
  ]) {
    const html = readFileSync(new URL("../" + page + ".html", import.meta.url), "utf8");
    for (const [key, value] of Object.entries(result.outputs)) {
      assert.ok(html.includes('data-out="' + key + '">' + value + "</dd>"), page + " initial " + key);
    }
    assert.ok(html.includes(result.note), page + " initial interpretation");
    assert.ok(html.includes(result.view), page + " initial chart");
  }
});

it("weights each retry delay by the probability of reaching it", () => {
  const data = { base:1000, factor:2, cap:30, attempts:5, jitter:1, p:50, ra:0 };
  const r = harness.backoffCalc(data);
  assert.equal(r.outputs.mean, "1 s");
  assert.equal(r.outputs.full, "7.5 s");
  assert.equal(r.outputs.worst, "15 s");
  assert.equal((r.view.match(/<b>0.25 s<\/b>/g) ?? []).length, 4);
  assert.equal(harness.backoffCalc({...data, attempts:1}).outputs.mean, "0 s");
  assert.equal(harness.backoffCalc({...data, jitter:0}).outputs.mean, "2 s");
  assert.equal(harness.backoffCalc({...data, attempts:2, ra:5}).outputs.mean, "2.5 s");
  assert.equal(harness.backoffCalc({...data, p:100}).outputs.mean, "0 s");
  assert.equal(harness.backoffCalc({...data, p:0}).outputs.mean, "7.5 s");
});

it("distinguishes reversed verdicts, constant verdicts, and missing classes", () => {
  assert.equal(scoring.agreement(0,100,100,0).corrected, .5);
  assert.equal(scoring.agreement(0,75,25,0).j, -1);
  assert.equal(scoring.agreement(65,65,35,35).corrected, null);
  assert.equal(scoring.agreement(100,0,0,0).kappa, null);
  assert.match(scoring.judgeLab({tp:0,fn:100,fp:100,tn:0}).note, /翻转标签/);
  for (const args of [[0,0,0,0],[1,0,0,0],[0,0,1,1]]) {
    const [tp,fn,fp,tn] = args;
    const r = scoring.judgeLab({tp,fn,fp,tn});
    assert.equal(r.outputs.j, "未定义");
    assert.doesNotMatch(JSON.stringify(r), /NaN|Infinity/);
  }
});
