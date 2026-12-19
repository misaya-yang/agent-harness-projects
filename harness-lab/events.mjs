export const SCHEMA_VERSION = "1.0";

export const EXECUTION_MODES = Object.freeze({
  LIVE: "live",
  REPLAY: "replay",
  MOCK: "mock",
});

export const VALID_MODES = new Set(Object.values(EXECUTION_MODES));

export const EVENT_TYPES = Object.freeze({
  RUN_STARTED: "run.started",
  STDOUT: "stdout",
  STDERR: "stderr",
  MESSAGE: "message",
  TOOL_CALL: "tool.call",
  TOOL_RESULT: "tool.result",
  ERROR: "error",
  RUN_COMPLETED: "run.completed",
});

export const VALID_EVENT_TYPES = new Set(Object.values(EVENT_TYPES));

/**
 * Create a normalized event conforming to the shared harness event schema.
 * Enforces that non-live modes ("replay", "mock") can never impersonate live runs.
 */
export function createNormalizedEvent({
  seq,
  timestamp = new Date().toISOString(),
  adapter,
  mode,
  type,
  payload = {},
  raw,
  meta,
}) {
  if (!adapter || typeof adapter !== "string") {
    throw new TypeError("Normalized event requires a non-empty string adapter slug");
  }
  if (!VALID_MODES.has(mode)) {
    throw new TypeError(`Invalid execution mode "${mode}". Expected one of: ${[...VALID_MODES].join(", ")}`);
  }
  if (!VALID_EVENT_TYPES.has(type)) {
    throw new TypeError(`Invalid event type "${type}". Expected one of: ${[...VALID_EVENT_TYPES].join(", ")}`);
  }
  if (!Number.isInteger(seq) || seq < 0) {
    throw new TypeError(`Normalized event seq must be a non-negative integer, received: ${seq}`);
  }

  const isLive = mode === EXECUTION_MODES.LIVE;
  const event = {
    schemaVersion: SCHEMA_VERSION,
    seq,
    timestamp: String(timestamp),
    adapter,
    mode,
    isLive,
    type,
    payload: payload && typeof payload === "object" ? payload : { value: payload },
  };

  if (meta && typeof meta === "object") {
    event.meta = meta;
  }
  if (raw !== undefined) {
    event.raw = raw;
  }

  return event;
}

/**
 * Validate an event against the shared schema and mode guardrails.
 */
export function validateNormalizedEvent(event) {
  const errors = [];
  if (!event || typeof event !== "object") {
    return { valid: false, errors: ["Event must be an object"] };
  }
  if (event.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`Expected schemaVersion "${SCHEMA_VERSION}", got "${event.schemaVersion}"`);
  }
  if (!Number.isInteger(event.seq) || event.seq < 0) {
    errors.push("seq must be a non-negative integer");
  }
  if (typeof event.timestamp !== "string" || !event.timestamp) {
    errors.push("timestamp must be a non-empty ISO string");
  }
  if (typeof event.adapter !== "string" || !event.adapter) {
    errors.push("adapter must be a non-empty string");
  }
  if (!VALID_MODES.has(event.mode)) {
    errors.push(`Invalid mode "${event.mode}"`);
  }
  if (typeof event.isLive !== "boolean") {
    errors.push("isLive must be a boolean");
  } else {
    const expectedLive = event.mode === EXECUTION_MODES.LIVE;
    if (event.isLive !== expectedLive) {
      errors.push(`isLive (${event.isLive}) does not match mode "${event.mode}"`);
    }
  }
  if (!VALID_EVENT_TYPES.has(event.type)) {
    errors.push(`Invalid event type "${event.type}"`);
  }
  if (!event.payload || typeof event.payload !== "object") {
    errors.push("payload must be an object");
  }
  return { valid: errors.length === 0, errors };
}
