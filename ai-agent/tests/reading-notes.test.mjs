import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { runnerImport } from "vite";

const root = new URL("../", import.meta.url);
const read = file => readFileSync(new URL(file, root), "utf8");

test("definitions are local, bounded and never replace actual links or code", async () => {
  const { module: { addNotes } } = await runnerImport(fileURLToPath(new URL("scripts/reading-notes.ts", root)),
    { configFile: false, logLevel: "error" });
  let courses = 0, links = 0;
  for (const file of readdirSync(root).filter(name => name.endsWith(".html"))) {
    const source = read(file);
    const html = addNotes(source, "https://academy.example");
    if (!source.includes('<section class="chapter')) {
      assert.equal(html, source, file);
      continue;
    }
    courses++;
    const refs = [...html.matchAll(/class="concept-word" type="button" popovertarget="([^"]+)"/g)].map(m => m[1]);
    const targets = [...html.matchAll(/<aside popover id="([^"]+)"/g)].map(m => m[1]);
    assert.ok(refs.length, file);
    assert.deepEqual([...new Set(refs)], targets, file);
    assert.deepEqual(html.match(/<pre\b[^>]*>[\s\S]*?<\/pre>/g), source.match(/<pre\b[^>]*>[\s\S]*?<\/pre>/g), file);
    for (const [match] of html.matchAll(/<(a|code|h[1-6])\b[^>]*>[\s\S]*?<\/\1>/g)) {
      assert.ok(!match.includes('class="concept-word"'), file);
    }
    links += [...html.matchAll(/href="https:\/\/academy\.example\/research\.html#/g)].length;
    assert.ok(gzipSync(html).length - gzipSync(source).length < 4096, file);
  }
  assert.equal(courses, 16);
  assert.equal(links, 7);
});

test("the recall example uses effective dates and never lets a pin override revocation", async () => {
  // Run the predicate shown to the reader, without the rest of the storage sketch.
  const source = read("memory.html").replace(/<[^>]*>/g, "")
    .replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
  const snippet = source.match(/const activeAt = [^;]+;/)?.[0];
  assert.ok(snippet);
  const js = ts.transpileModule("export " + snippet, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  const { activeAt } = await import("data:text/javascript," + encodeURIComponent(js));
  const old = { valid_from: "2026-03-01", valid_to: "2026-03-10" };
  const next = { valid_from: "2026-03-10" };
  for (const day of ["08", "09", "10", "11"]) {
    const valid = activeAt("2026-03-" + day);
    assert.deepEqual([old, next].filter(valid), [Number(day) < 10 ? old : next]);
    for (const veto of [{ revoked: true }, { archived: true }, { valid_until: "2026-03-08" }]) {
      assert.equal(valid({ valid_from: "2026-03-01", pinned: true, ...veto }), false);
    }
  }
});
