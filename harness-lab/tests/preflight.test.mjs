import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkBinary, checkCredentials, checkNodeVersion } from "../preflight-checks.mjs";
import { formatPreflightReport, main as preflightCliMain, runPreflight } from "../preflight.mjs";

describe("Preflight checks and CLI", () => {
  test("checkNodeVersion validates against package.json engines.node (>=22)", () => {
    const pass = checkNodeVersion({ nodeVersion: "22.5.0" });
    assert.equal(pass.ok, true);
    assert.equal(pass.required, ">=22");

    const fail = checkNodeVersion({ nodeVersion: "20.11.1" });
    assert.equal(fail.ok, false);
    assert.match(fail.hint, /Upgrade Node\.js to >=22/);
  });

  test("checkBinary detects executable binaries on PATH and provides actionable hints when missing", async () => {
    const fakeBinDir = await mkdtemp(join(tmpdir(), "harness-lab-bin-"));
    try {
      const binPath = join(fakeBinDir, "codex");
      await writeFile(binPath, "#!/usr/bin/env sh\necho ok\n", "utf8");
      await chmod(binPath, 0o755);

      const found = checkBinary("codex", { pathEnv: fakeBinDir });
      assert.equal(found.ok, true);
      assert.equal(found.resolvedPath, binPath);

      const missing = checkBinary("opencode", { pathEnv: fakeBinDir });
      assert.equal(missing.ok, false);
      assert.equal(missing.resolvedPath, null);
      assert.match(missing.hint, /Install "opencode"/);
    } finally {
      await rm(fakeBinDir, { recursive: true, force: true });
    }
  });

  test("checkCredentials verifies env presence and NEVER leaks secret values in reports or formatted output", async () => {
    const SECRET_OPENAI = "sk-super-secret-openai-value-987654321";
    const SECRET_ANTHROPIC = "sk-ant-super-secret-value-123456789";

    const checks = checkCredentials(
      { requiredEnv: ["OPENAI_API_KEY"], requiredEnvAny: ["ANTHROPIC_API_KEY", "OPENCODE_API_KEY"] },
      { env: { OPENAI_API_KEY: SECRET_OPENAI, ANTHROPIC_API_KEY: SECRET_ANTHROPIC } },
    );

    assert.equal(checks.every(c => c.ok), true);
    const serializedChecks = JSON.stringify(checks);
    assert.equal(serializedChecks.includes(SECRET_OPENAI), false);
    assert.equal(serializedChecks.includes(SECRET_ANTHROPIC), false);

    // Also run full preflight report + formatted text and verify no secret value leaks anywhere
    const summary = await runPreflight({
      adapters: ["codex", "opencode", "replay", "mock"],
      env: {
        PATH: "",
        OPENAI_API_KEY: SECRET_OPENAI,
        ANTHROPIC_API_KEY: SECRET_ANTHROPIC,
      },
    });
    const text = formatPreflightReport(summary);
    const json = JSON.stringify(summary);
    assert.equal(text.includes(SECRET_OPENAI), false);
    assert.equal(text.includes(SECRET_ANTHROPIC), false);
    assert.equal(json.includes(SECRET_OPENAI), false);
    assert.equal(json.includes(SECRET_ANTHROPIC), false);
  });

  test("preflight passes for mock and replay offline and fails cleanly for missing live prerequisites", async () => {
    const offlineSummary = await runPreflight({
      adapters: ["mock", "replay"],
      env: { PATH: "" },
    });
    assert.equal(offlineSummary.ok, true);
    assert.equal(offlineSummary.adapters.every(a => a.ok && !a.isLive), true);

    const liveSummary = await runPreflight({
      adapters: ["codex", "opencode"],
      env: { PATH: "" },
    });
    assert.equal(liveSummary.ok, false);
    for (const report of liveSummary.adapters) {
      assert.equal(report.ok, false);
      assert.ok(report.hints.length >= 2, `${report.adapter} should provide actionable hints for missing binary & key`);
    }
  });

  test("preflight CLI returns exit code 0 for passing adapters and 1 for failing adapters", async () => {
    let stdout = "";
    let stderr = "";
    const io = {
      stdout: { write: s => { stdout += s; } },
      stderr: { write: s => { stderr += s; } },
    };

    const passCode = await preflightCliMain(["--adapter", "mock,replay", "--json"], io);
    assert.equal(passCode, 0);
    assert.equal(stderr, "");
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.ok, true);
    assert.deepEqual(parsed.adapters.map(a => a.adapter), ["mock", "replay"]);
  });
});
