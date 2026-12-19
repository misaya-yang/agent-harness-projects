import { defaultRegistry } from "./adapters/registry.mjs";
import { validateNormalizedEvent } from "./events.mjs";

/**
 * Execute one task through a registered harness adapter in an isolated workspace.
 * Enforces preflight checks (unless skipPreflight is true), guarantees workspace cleanup
 * in a finally block (unless keepWorkspace is true), and validates normalized events.
 */
export async function runWithAdapter({
  adapter: adapterOrSlug,
  task,
  registry = defaultRegistry,
  preflightOptions = {},
  workspaceOptions = {},
  runOptions = {},
  skipPreflight = false,
  keepWorkspace = false,
}) {
  const adapter = typeof adapterOrSlug === "string"
    ? registry.get(adapterOrSlug)
    : adapterOrSlug;

  const preflight = skipPreflight
    ? { adapter: adapter.slug, mode: adapter.mode, isLive: adapter.isLive, ok: true, checks: [], hints: [] }
    : await adapter.preflight({ ...preflightOptions, tracePath: runOptions.tracePath ?? task?.tracePath });

  if (!preflight.ok) {
    return {
      ok: false,
      adapter: adapter.slug,
      mode: adapter.mode,
      isLive: adapter.isLive,
      preflight,
      workspacePath: null,
      workspaceId: null,
      rawResult: null,
      events: [],
    };
  }

  const workspace = await adapter.prepareWorkspace(task, workspaceOptions);
  const workspacePath = workspace.path;
  const workspaceId = workspace.id;

  try {
    const rawResult = await adapter.run(task, workspace, runOptions);
    const events = adapter.normalizeEvents(rawResult, {
      workspaceId,
      workspacePath,
      taskId: task?.id ?? null,
    });

    for (const event of events) {
      const check = validateNormalizedEvent(event);
      if (!check.valid) {
        throw new Error(`Adapter "${adapter.slug}" produced invalid event: ${check.errors.join("; ")}`);
      }
      if (!adapter.isLive && (event.isLive || event.mode === "live")) {
        throw new Error(`Non-live adapter "${adapter.slug}" attempted to emit a live event`);
      }
    }

    const completed = events.findLast(event => event.type === "run.completed");
    return {
      ok: Boolean(completed?.payload?.ok),
      adapter: adapter.slug,
      mode: adapter.mode,
      isLive: adapter.isLive,
      preflight,
      workspacePath,
      workspaceId,
      rawResult,
      events,
    };
  } finally {
    if (!keepWorkspace) {
      await workspace.cleanup();
    }
  }
}

/**
 * Run one task sequentially across multiple adapters.
 * Each adapter receives its own fresh isolated workspace copied from the untouched fixture.
 */
export async function compareAdapters({
  adapters,
  task,
  registry = defaultRegistry,
  preflightOptions = {},
  workspaceOptions = {},
  runOptionsByAdapter = {},
  skipPreflight = false,
  keepWorkspace = false,
}) {
  if (!Array.isArray(adapters) || adapters.length === 0) {
    throw new TypeError("compareAdapters requires a non-empty array of adapter slugs");
  }

  const results = [];
  for (const slug of adapters) {
    const result = await runWithAdapter({
      adapter: slug,
      task,
      registry,
      preflightOptions,
      workspaceOptions,
      runOptions: runOptionsByAdapter[slug] ?? {},
      skipPreflight,
      keepWorkspace,
    });
    results.push(result);
  }
  return results;
}
