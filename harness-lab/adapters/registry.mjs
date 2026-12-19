import { assertValidAdapter } from "./contract.mjs";
import { createCodexAdapter } from "./codex.mjs";
import { createMockAdapter } from "./mock.mjs";
import { createOpenCodeAdapter } from "./opencode.mjs";
import { createReplayAdapter } from "./replay.mjs";

/**
 * Central adapter registry keyed by harness slug.
 * Callers select adapters by slug; new harnesses can be registered without
 * modifying the workspace helper or runner core.
 */
export class AdapterRegistry {
  #adapters = new Map();

  register(adapter, { override = false } = {}) {
    assertValidAdapter(adapter);
    if (this.#adapters.has(adapter.slug) && !override) {
      throw new Error(`Adapter "${adapter.slug}" is already registered`);
    }
    this.#adapters.set(adapter.slug, adapter);
    return adapter;
  }

  get(slug) {
    const adapter = this.#adapters.get(slug);
    if (!adapter) {
      const available = this.slugs().join(", ");
      throw new Error(`Unknown harness adapter "${slug}". Registered adapters: ${available}`);
    }
    return adapter;
  }

  has(slug) {
    return this.#adapters.has(slug);
  }

  slugs() {
    return [...this.#adapters.keys()];
  }

  list() {
    return [...this.#adapters.values()];
  }
}

export function createDefaultRegistry() {
  const registry = new AdapterRegistry();
  registry.register(createCodexAdapter());
  registry.register(createOpenCodeAdapter());
  registry.register(createReplayAdapter());
  registry.register(createMockAdapter());
  return registry;
}

export const defaultRegistry = createDefaultRegistry();

export function getAdapter(slug) {
  return defaultRegistry.get(slug);
}

export function registerAdapter(adapter, options) {
  return defaultRegistry.register(adapter, options);
}

export function listAdapters() {
  return defaultRegistry.list();
}
