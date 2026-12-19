import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import {
  AdapterRegistry,
  assertValidAdapter,
  createDefaultRegistry,
  defaultRegistry,
  HarnessAdapter,
  REQUIRED_ADAPTER_METHODS,
} from "../adapters/index.mjs";
import { createNormalizedEvent, EVENT_TYPES, EXECUTION_MODES, validateNormalizedEvent } from "../events.mjs";
import { runWithAdapter } from "../runner.mjs";

const SAMPLE_FIXTURE = resolve(import.meta.dirname, "../fixtures/sample-task");

describe("HarnessAdapter contract & central registry", () => {
  test("defaultRegistry registers codex, opencode, replay, and mock keyed by slug", () => {
    assert.deepEqual(defaultRegistry.slugs().sort(), ["codex", "mock", "opencode", "replay"]);
    for (const slug of ["codex", "opencode", "replay", "mock"]) {
      const adapter = defaultRegistry.get(slug);
      assert.equal(adapter.slug, slug);
      assertValidAdapter(adapter);
      for (const method of REQUIRED_ADAPTER_METHODS) {
        assert.equal(typeof adapter[method], "function", `${slug} must implement ${method}()`);
      }
    }
  });

  test("live adapters reference pinned upstream snapshots from source-snapshots.json", () => {
    const codex = defaultRegistry.get("codex");
    const opencode = defaultRegistry.get("opencode");
    assert.equal(codex.pinnedSnapshot?.repo, "openai/codex");
    assert.match(codex.pinnedSnapshot?.sha ?? "", /^[0-9a-f]{40}$/);
    assert.equal(opencode.pinnedSnapshot?.repo, "anomalyco/opencode");
    assert.match(opencode.pinnedSnapshot?.sha ?? "", /^[0-9a-f]{40}$/);
  });

  test("assertValidAdapter rejects missing methods or mismatched mode/isLive", () => {
    assert.throws(() => assertValidAdapter(null), /object/);
    assert.throws(
      () => assertValidAdapter({ slug: "broken", mode: "live", isLive: true }),
      /missing required method "preflight\(\)"/,
    );
    assert.throws(
      () =>
        assertValidAdapter({
          slug: "impostor",
          mode: "mock",
          isLive: true,
          preflight() {},
          prepareWorkspace() {},
          run() {},
          normalizeEvents() {},
        }),
      /inconsistent isLive/,
    );
  });

  test("registry throws clear error for unknown slug and duplicate registration", () => {
    const registry = createDefaultRegistry();
    assert.throws(() => registry.get("nonexistent"), /Unknown harness adapter "nonexistent"/);
    assert.throws(() => registry.register(registry.get("mock")), /already registered/);
  });

  test("a third pinned harness (e.g. deepseek) can be added without modifying workspace or runner core", async () => {
    class DeepSeekStubAdapter extends HarnessAdapter {
      constructor() {
        super({
          slug: "deepseek",
          name: "DeepSeek Harness",
          mode: EXECUTION_MODES.MOCK,
          description: "Stub adapter demonstrating pluggable registration",
        });
      }
      async preflight() {
        return { adapter: this.slug, mode: this.mode, isLive: false, ok: true, checks: [], hints: [] };
      }
      async run(task, workspace) {
        return { cwd: workspace.path, prompt: task.prompt, exitCode: 0 };
      }
      normalizeEvents(raw) {
        return [
          createNormalizedEvent({
            seq: 0,
            adapter: this.slug,
            mode: EXECUTION_MODES.MOCK,
            type: EVENT_TYPES.RUN_COMPLETED,
            payload: { exitCode: raw.exitCode, ok: true },
          }),
        ];
      }
    }

    const registry = new AdapterRegistry();
    registry.register(new DeepSeekStubAdapter());
    assert.equal(registry.get("deepseek").pinnedSnapshot?.repo, "deepseek-ai/deepseek-harness");

    const result = await runWithAdapter({
      adapter: "deepseek",
      registry,
      task: { fixtureDir: SAMPLE_FIXTURE, prompt: "hello" },
    });
    assert.equal(result.ok, true);
    assert.equal(result.adapter, "deepseek");
    assert.equal(result.events.length, 1);
    assert.equal(validateNormalizedEvent(result.events[0]).valid, true);
  });
});
