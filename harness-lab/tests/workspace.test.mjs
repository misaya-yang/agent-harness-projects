import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { prepareIsolatedWorkspace } from "../workspace.mjs";

const SAMPLE_FIXTURE = resolve(import.meta.dirname, "../fixtures/sample-task");

async function snapshotDirectoryDigest(dir) {
  const entries = (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  const hash = createHash("sha256");
  for (const entry of entries) {
    hash.update(entry.name);
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      hash.update("DIR");
      hash.update(await snapshotDirectoryDigest(full));
    } else {
      hash.update("FILE");
      hash.update(await readFile(full));
    }
  }
  return hash.digest("hex");
}

describe("Workspace isolation helper", () => {
  test("copies fixture into a unique temp directory, supports reset and cleanup, and never mutates fixture", async () => {
    const beforeDigest = await snapshotDirectoryDigest(SAMPLE_FIXTURE);

    const ws1 = await prepareIsolatedWorkspace(SAMPLE_FIXTURE, { adapter: "codex" });
    const ws2 = await prepareIsolatedWorkspace(SAMPLE_FIXTURE, { adapter: "opencode" });

    try {
      assert.notEqual(ws1.path, SAMPLE_FIXTURE);
      assert.notEqual(ws2.path, SAMPLE_FIXTURE);
      assert.notEqual(ws1.path, ws2.path);
      assert.notEqual(ws1.id, ws2.id);

      // Mutate ws1 heavily: edit existing file, delete file, add extra file
      await writeFile(join(ws1.path, "notes.txt"), "MUTATED BY HARNESS 1\n", "utf8");
      await writeFile(join(ws1.path, "extra-artifact.log"), "temp output", "utf8");
      await rm(join(ws1.path, "README.md"));

      // ws2 must be completely unaffected by ws1 mutations
      const ws2Notes = await readFile(join(ws2.path, "notes.txt"), "utf8");
      assert.match(ws2Notes, /Always run each harness in an isolated temporary workspace/);
      assert.equal(existsSync(join(ws2.path, "extra-artifact.log")), false);

      // reset() restores ws1 to clean fixture snapshot
      await ws1.reset();
      assert.equal(existsSync(join(ws1.path, "extra-artifact.log")), false);
      assert.equal(existsSync(join(ws1.path, "README.md")), true);
      assert.equal(await snapshotDirectoryDigest(ws1.path), beforeDigest);
    } finally {
      await ws1.cleanup();
      await ws2.cleanup();
    }

    assert.equal(existsSync(ws1.path), false);
    assert.equal(existsSync(ws2.path), false);
    // Calling cleanup twice is safe/idempotent
    await ws1.cleanup();

    // Source fixture must remain byte-for-byte identical
    const afterDigest = await snapshotDirectoryDigest(SAMPLE_FIXTURE);
    assert.equal(afterDigest, beforeDigest);
  });

  test("ignores source Git metadata when copying and resetting fixtures", async () => {
    const fixture = await mkdtemp(join(tmpdir(), "harness-source-"));
    try {
      await writeFile(join(fixture, ".git"), "gitdir: original-repo\n");
      await writeFile(join(fixture, "sample"), "keep me");
      const ws = await prepareIsolatedWorkspace(fixture);
      try {
        assert.equal(existsSync(join(ws.path, ".git")), false);
        await ws.reset();
        assert.equal(existsSync(join(ws.path, ".git")), false);
        assert.equal(await readFile(join(ws.path, "sample"), "utf8"), "keep me");
        assert.equal(await readFile(join(fixture, ".git"), "utf8"), "gitdir: original-repo\n");
      } finally {
        await ws.cleanup();
      }
    } finally {
      await rm(fixture, { recursive: true, force: true });
    }
  });

  test("rejects symbolic links in fixtures without leaving a partial copy", { skip: process.platform === "win32" }, async () => {
    const temp = await mkdtemp(join(tmpdir(), "harness-link-check-"));
    try {
      const fixture = join(temp, "fixture");
      const work = join(temp, "work");
      const marker = join(temp, "synthetic-marker.txt");
      await mkdir(fixture);
      await mkdir(work);
      await writeFile(marker, "test marker");
      await symlink(marker, join(fixture, "link"));
      await assert.rejects(prepareIsolatedWorkspace(fixture, { baseTempDir: work }), /links and special files are not copied/);
      assert.deepEqual(await readdir(work), []);
      assert.equal(await readFile(marker, "utf8"), "test marker");

      const link = join(temp, "fixture-link");
      await symlink(fixture, link);
      await assert.rejects(prepareIsolatedWorkspace(link, { baseTempDir: work }), /symbolic links are not allowed/);
      assert.deepEqual(await readdir(work), []);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  });

  test("throws clear error when fixture directory is missing", async () => {
    await assert.rejects(
      () => prepareIsolatedWorkspace(join(SAMPLE_FIXTURE, "does-not-exist")),
      /Fixture directory does not exist/,
    );
  });
});
