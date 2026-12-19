import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import ts from "typescript";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const source = ts.transpileModule(read("src/projects-play/models.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const {
  orderedReads, nextGoalTurn, grokReads, rewindEvidence, inboxCut, piCatalog,
  ordinaryTurn, resumeCodeMode, deliveryCases, preparedWindow, replayClaim, refundLedger,
} = await import("data:text/javascript," + encodeURIComponent(source));

it("opens each course on a distinct exercise with a return path and a pinned source", () => {
  const snapshots = JSON.parse(read("scripts/source-snapshots.json"));
  for (const [slug, { repo, sha }] of Object.entries(snapshots)) {
    const html = read(slug + ".html");
    const id = html.match(/class="hero-cta">\s*<a class="btn-primary" href="#([\w-]+)"/)?.[1];
    assert.ok(id, slug);
    const [block, note] = html.split(`id="${id}"`)[1].split('class="pp-note"');
    assert.ok(block?.includes("<form hidden") && block.includes("data-pp-result") && block.includes("data-pp-reset"), slug);
    assert.ok(html.includes(`data-pp-recall="${id}"`), slug);
    assert.ok(html.includes('href="/src/styles/projects-play.css"'), slug);
    const module = read("src/projects-play/" + slug + ".ts");
    assert.ok(module.includes(`experiment("${id}"`), slug);
    const proof = note.split(/<\/(?:figcaption|div)>/)[0];
    assert.ok(proof.includes(`github.com/${repo}/blob/${sha}`), slug);
  }
});

it("Codex separates ordered writes from physical completion and the merge", () => {
  const blocked = orderedReads(4, false, 3);
  assert.equal(blocked.rows[1].done, true);
  assert.equal(blocked.rows[1].visible, false);
  assert.equal(orderedReads(4, true, 3).rows[0].visible, true);
  for (let weather = 1; weather <= 8; weather++) {
    for (const busFirst of [true, false]) {
      const { rows, merge, finish } = orderedReads(weather, busFirst, 0);
      assert.ok(rows[0].commit <= rows[1].commit);
      assert.equal(rows[0].commit, rows[0].end);
      assert.equal(rows[1].commit, Math.max(weather, 3));
      assert.equal(merge + 1, finish);
      for (let t = 0; t <= finish; t++) {
        const state = orderedReads(weather, busFirst, t);
        assert.ok(state.rows.every(row => !row.visible || row.done));
        assert.equal(state.rows.every(row => row.visible), t >= merge);
      }
    }
  }
});

it("a completed turn cannot, by itself, authorize automatic goal continuation", () => {
  assert.equal(nextGoalTurn(false, "free"), "paused");
  assert.equal(nextGoalTurn(true, "busy"), "busy");
  assert.equal(nextGoalTurn(true, "queued"), "pending");
  assert.equal(nextGoalTurn(true, "free"), "admit");
});

it("Grok's known path aliases serialize writes without choosing a winner", () => {
  const [first, second] = ["a", "b"].map(who => grokReads("alias", true, who));
  assert.deepEqual(first.rows.map(r => r.start), [0, 4]);
  assert.deepEqual(second.rows.map(r => r.start), [3, 0]);
  assert.equal(first.end, second.end);
  assert.equal(first.end, 7);
  assert.equal(grokReads("alias", false, "a").end, 4);
  assert.equal(grokReads("other", true, "a").shared, false);
  assert.equal(grokReads("shell", true, "b").opaque, true);
});

it("rewinding a conversation does not update an existing test record", () => {
  assert.deepEqual(rewindEvidence("chat", "v1"), { file: "v2", conversation: "v1", checked: false, coherent: false });
  assert.equal(rewindEvidence("files", "v1").checked, true);
  assert.equal(rewindEvidence("all", "v2").checked, false);
  assert.equal(rewindEvidence("none", "job").checked, false);
});

it("DeepSeek restores an interrupted claim only where the recovery path owns it", () => {
  assert.deepEqual(inboxCut("stop").queue, ["A", "B"]);
  assert.deepEqual(inboxCut("clear").queue, []);
  for (const action of ["fork", "step", "blocked"]) {
    assert.deepEqual(inboxCut(action).queue, ["B"]);
    assert.equal(inboxCut(action).step, action === "step");
  }
});

it("Pi does not apply the named Codemode timeout to all discovery", () => {
  assert.deepEqual(piCatalog("wide", 15), { wait: 0, remote: false, timedOut: false });
  assert.equal(piCatalog("wide", 0).remote, true);
  assert.equal(piCatalog("named", 55).remote, true);
  assert.deepEqual(piCatalog("named", 65), { wait: 60, remote: false, timedOut: true });
  assert.deepEqual(piCatalog("search", 65), { wait: 65, remote: true, timedOut: false });
});

it("OpenCode checks the script snapshot separately from direct-turn recovery limits", () => {
  assert.equal(resumeCodeMode(true, "compatible"), "owner");
  assert.deepEqual(ordinaryTurn(true, 10), { attempt: 10, outcome: "owner" });
  assert.deepEqual(ordinaryTurn(false, 10), { attempt: 11, outcome: "exhausted" });
  assert.deepEqual(ordinaryTurn(false, 9), { attempt: 10, outcome: "resume" });
  assert.equal(resumeCodeMode(false, "compatible"), "reattach");
  for (const status of ["missing", "changed", "cancelled"]) {
    assert.equal(resumeCodeMode(false, status), "interrupt");
  }
});

it("OpenClaw parent consumption does not imply a channel receipt", () => {
  const { waiting, denied, lost, arrived } = deliveryCases;
  assert.match(lost.parent, /consumed/);
  assert.match(arrived.parent, /consumed/);
  assert.equal(lost.next, "verify");
  assert.equal(arrived.next, "done");
  assert.equal(waiting.next, "wait");
  assert.equal(denied.next, "history");
});

it("Hermes keeps every appended message and rejects a replacement with identical words", () => {
  for (let tail = 0; tail <= 3; tail++) {
    assert.equal(preparedWindow("keep", tail).mismatch, -1);
    assert.equal(preparedWindow("keep", tail).extra.length, tail);
    for (const kind of ["same", "replace", "draft"]) {
      assert.equal(preparedWindow(kind, tail).mismatch, 1);
    }
  }
  const { prepared, current } = preparedWindow("same", 3);
  assert.equal(prepared[1].text, current[1].text);
  assert.notEqual(prepared[1].uid, current[1].uid);
});

it("Dify verifies the pause actually loaded before locking, including a late first read", () => {
  for (const [race, owner] of [["a", "甲"], ["b", "乙"], ["move", ""], ["late", "乙"], ["stop", ""]]) {
    const outcome = replayClaim(race);
    assert.equal(outcome.owner, owner);
    assert.equal(outcome.events.filter(frame => frame.reason.includes("resumed_at")).length, Number(Boolean(owner)));
    assert.equal(outcome.events[0].database, "PAUSED · P7");
  }
  const early = replayClaim("move").events.at(-1);
  const late = replayClaim("late").events.at(-1);
  assert.equal(early.right, "拒绝");
  assert.equal(early.database, "PAUSED · P8");
  assert.equal(late.right, "领到 P8");
  assert.equal(late.database, "RUNNING · P8");
});

it("the illustrative downstream ledger distinguishes a lookup from a duplicate send", () => {
  assert.equal(refundLedger("").known, false);
  assert.deepEqual(refundLedger("query"), { known: true, sent: 1, payouts: 1 });
  assert.deepEqual(refundLedger("same"), { known: true, sent: 2, payouts: 1 });
  assert.deepEqual(refundLedger("new"), { known: true, sent: 2, payouts: 2 });
});
