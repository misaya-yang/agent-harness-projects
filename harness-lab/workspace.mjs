import { randomUUID } from "node:crypto";
import { cp, lstat, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

const copyFixture = (fixture, destination) => cp(fixture, destination, {
  recursive: true,
  force: true,
  filter: async source => {
    if (source !== fixture && basename(source) === ".git") return false;
    const entry = await lstat(source);
    if (!entry.isDirectory() && !entry.isFile()) {
      throw new TypeError("Fixture entries must be regular files or directories; links and special files are not copied.");
    }
    return true;
  },
});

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
    info = await lstat(resolvedFixture);
  } catch (error) {
    throw new Error(`Fixture directory does not exist: ${resolvedFixture}`, { cause: error });
  }
  if (!info.isDirectory()) {
    throw new Error(`Fixture path is not a directory (symbolic links are not allowed): ${resolvedFixture}`);
  }

  const adapterTag = String(options.adapter ?? "harness").replace(/[^a-zA-Z0-9_-]/g, "-");
  const baseTempDir = options.baseTempDir ? resolve(options.baseTempDir) : tmpdir();
  const prefix = join(baseTempDir, `harness-lab-${adapterTag}-`);
  const workspacePath = await mkdtemp(prefix);

  if (resolve(workspacePath) === resolvedFixture) {
    throw new Error("Isolated workspace path must not equal source fixture directory");
  }

  try {
    await copyFixture(resolvedFixture, workspacePath);
  } catch (error) {
    await rm(workspacePath, { recursive: true, force: true });
    throw error;
  }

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
      await copyFixture(resolvedFixture, workspacePath);
      return workspacePath;
    },

    /**
     * Remove the temporary workspace directory. Safe to call multiple times.
     */
    async cleanup() {
      if (cleaned) return;
      await rm(workspacePath, { recursive: true, force: true });
      cleaned = true;
    },

    get isCleaned() {
      return cleaned;
    },
  };

  return workspace;
}
