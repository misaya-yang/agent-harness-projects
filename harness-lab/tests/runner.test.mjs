import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { compareAdapters } from "../runner.mjs";

const SAMPLE_FIXTURE = resolve(import.meta.dirname, "../fixtures/sample-task");

async function digestDir(dir) {
  const entries = (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  const hash = createHash("sha256");
  for (const entry of entries) {
    hash.update(entry.name);
    const full = join(dir, entry.name);
    hash.update(entry.isDirectory() ? await digestDir(full) : await readFile(full));
  }
  return hash.digest("hex");
}

describe("Runner sequential multi-adapter isolation", () => {
  test("running two adapters sequentially creates separate temp workspaces, cleans them up, and leaves source fixture byte-for-byte unchanged", async () => {
    const beforeDigest = await digestDir(SAMPLE_FIXTURE);

    const results = await compareAdapters({
      adapters: ["mock", "replay"],
      task: {
        id: "compare-1",
        fixtureDir: SAMPLE_FIXTURE,
        prompt: "Compare mock and replay on the same fixture",
      },
      runOptionsByAdapter: {
        mock: {
          mutateWorkspace: async cwd => {
            await writeFile(join(cwd, "notes.txt"), "overwritten during mock run", "utf8");
            await writeFile(join(cwd, "scratch.tmp"), "temporary file", "utf8");
          },
        },
      },
    });

    assert.equal(results.length, 2);
    const [mockRun, replayRun] = results;
    assert.equal(mockRun.ok, true);
    assert.equal(replayRun.ok, true);

    // Distinct isolated workspaces were created
    assert.ok(mockRun.workspacePath);
    assert.ok(replayRun.workspacePath);
    assert.notEqual(mockRun.workspacePath, replayRun.workspacePath);
    assert.notEqual(mockRun.workspacePath, SAMPLE_FIXTURE);
    assert.notEqual(replayRun.workspacePath, SAMPLE_FIXTURE);

    // Both temporary workspaces were cleaned up after completion
    assert.equal(existsSync(mockRun.workspacePath), false);
    assert.equal(existsSync(replayRun.workspacePath), false);

    // Original fixture directory is byte-for-byte unchanged
    const afterDigest = await digestDir(SAMPLE_FIXTURE);
    assert.equal(afterDigest, beforeDigest);
  });
});
