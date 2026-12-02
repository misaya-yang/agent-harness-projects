import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { atlasLinks, atlasSection } from "./atlas-links.mjs";
import { lessons } from "./curriculum.mjs";

test("every bridge to the Agent site points at a real chapter", () => {
  const ids = new Set(lessons.map(lesson => lesson.id));
  for (const [id, links] of Object.entries(atlasLinks)) {
    assert.ok(ids.has(id), `unknown lesson ${id}`);
    for (const link of links) {
      const file = new URL(`../ai-agent${link.path}.html`, import.meta.url);
      assert.ok(existsSync(file), `missing page ${link.path}`);
      assert.match(readFileSync(file, "utf8"), new RegExp(`id="${link.hash}"`), `${link.path}#${link.hash}`);
      assert.ok(link.title && link.why && !/https?:/.test(link.why));
    }
    assert.match(atlasSection(id), /id="atlas"/);
  }
  assert.equal(atlasSection("0.1"), "");
});
