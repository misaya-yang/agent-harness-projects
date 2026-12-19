import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

/**
 * Copy a clean fixture snapshot into a unique temporary directory per run.
 * Never mutates the source fixture directory or shares a workspace between runs.
 */
export async function prepareIsolatedWorkspace(fixtureDir, options = {}) {
  if (!fixtureDir || typeof fixtureDir !== "string") {
    throw new TypeError("prepareIsolatedWorkspace requires a fixtureDir path");
  }

  const resolvedFixture = resolve(fixtureDir);
  let info;
  try {
    info = await stat(resolvedFixture);
  } catch (error) {
    throw new Error(`Fixture directory does not exist: ${resolvedFixture}`, { cause: error });
  }
  if (!info.isDirectory()) {
    throw new Error(`Fixture path is not a directory: ${resolvedFixture}`);
  }

  const adapterTag = String(options.adapter ?? "harness").replace(/[^a-zA-Z0-9_-]/g, "-");
  const baseTempDir = options.baseTempDir ? resolve(options.baseTempDir) : tmpdir();
  const prefix = join(baseTempDir, `harness-lab-${adapterTag}-`);
  const workspacePath = await mkdtemp(prefix);

  if (resolve(workspacePath) === resolvedFixture) {
    throw new Error("Isolated workspace path must not equal source fixture directory");
  }

  await cp(resolvedFixture, workspacePath, { recursive: true, force: true });

  let cleaned = false;
  const workspace = {
    id: randomUUID(),
    adapter: adapterTag,
    path: workspacePath,
    fixtureDir: resolvedFixture,
    createdAt: new Date().toISOString(),

    /**
     * Reset the temporary workspace back to a clean copy of the source fixture.
     */
    async reset() {
      if (cleaned) {
        throw new Error(`Cannot reset workspace ${workspacePath} after cleanup`);
      }
      const entries = await readdir(workspacePath);
      await Promise.all(
        entries.map(entry => rm(join(workspacePath, entry), { recursive: true, force: true })),
      );
      await cp(resolvedFixture, workspacePath, { recursive: true, force: true });
      return workspacePath;
    },

    /**
     * Remove the temporary workspace directory. Safe to call multiple times.
     */
    async cleanup() {
      if (cleaned) return;
      cleaned = true;
      await rm(workspacePath, { recursive: true, force: true });
    },

    get isCleaned() {
      return cleaned;
    },
  };

  return workspace;
}
