import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

export const SCHEMA_PATH = new URL(
  "../schemas/run-record.schema.json",
  import.meta.url,
);

const DEFAULT_SCHEMA = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));

export function loadRunRecordSchema() {
  return DEFAULT_SCHEMA;
}

function matchesSingleType(value, expectedType) {
  switch (expectedType) {
    case "null":
      return value === null;
    case "boolean":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "array":
      return Array.isArray(value);
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    default:
      return false;
  }
}

function validateAgainstSchema(value, schema, path, errors) {
  if (schema.type !== undefined) {
    const allowedTypes = Array.isArray(schema.type)
      ? schema.type
      : [schema.type];
    const ok = allowedTypes.some((t) => matchesSingleType(value, t));
    if (!ok) {
      errors.push(
        `${path}: expected type ${allowedTypes.join(" | ")}, got ${value === null ? "null" : Array.isArray(value) ? "array" : typeof value}`,
      );
      return;
    }
  }

  if (schema.enum !== undefined && !schema.enum.includes(value)) {
    errors.push(
      `${path}: expected one of [${schema.enum.join(", ")}], got ${JSON.stringify(value)}`,
    );
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(
        `${path}: string length ${value.length} is less than minLength ${schema.minLength}`,
      );
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${path}: value ${value} is less than minimum ${schema.minimum}`);
    }
  }

  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(value, reqKey)) {
          errors.push(`${path}: missing required property "${reqKey}"`);
        }
      }
    }

    const props = schema.properties ?? {};
    for (const [key, propSchema] of Object.entries(props)) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        validateAgainstSchema(value[key], propSchema, `${path}.${key}`, errors);
      }
    }

    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(props, key)) {
          errors.push(`${path}: unexpected additional property "${key}"`);
        }
      }
    }
  }
}

/**
 * Validate a single parsed run record against run-record.schema.json.
 * @param {unknown} record
 * @param {object} [schema]
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateRunRecord(record, schema = DEFAULT_SCHEMA) {
  const errors = [];
  validateAgainstSchema(record, schema, "$", errors);
  return { valid: errors.length === 0, errors };
}

/**
 * Parse and validate a JSONL string line by line.
 * @param {string} text
 * @param {string} [sourceLabel="<input>"]
 * @param {object} [schema]
 * @returns {{ records: object[], errors: Array<{ source: string, line: number, messages: string[] }> }}
 */
export function parseAndValidateJsonl(
  text,
  sourceLabel = "<input>",
  schema = DEFAULT_SCHEMA,
  { locations } = {},
) {
  const records = [];
  const errors = [];
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;
    const lineNumber = i + 1;

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      errors.push({
        source: sourceLabel,
        line: lineNumber,
        messages: [`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`],
      });
      continue;
    }

    const result = validateRunRecord(parsed, schema);
    if (!result.valid) {
      errors.push({
        source: sourceLabel,
        line: lineNumber,
        messages: result.errors,
      });
      continue;
    }

    records.push(parsed);
    locations?.push({ source: sourceLabel, line: lineNumber });
  }

  return { records, errors };
}

/**
 * Ignore an exact duplicate of a run record, but reject conflicting uses of its
 * globally unique ID. isDeepStrictEqual ignores JSON object key order.
 */
export function deduplicateRunRecords(records, locations = []) {
  const byId = new Map();
  const unique = [];
  const errors = [];

  for (const [index, record] of records.entries()) {
    const location = locations[index] ?? { source: "<records>", line: index + 1 };
    const prior = byId.get(record.run_id);
    if (!prior) {
      byId.set(record.run_id, { record, location });
      unique.push(record);
    } else if (!isDeepStrictEqual(record, prior.record)) {
      errors.push({
        ...location,
        messages: [
          `Conflicting contents for run_id ${JSON.stringify(record.run_id)}; first seen at ${prior.location.source}:${prior.location.line}`,
        ],
      });
    }
  }

  return { records: unique, errors, duplicateCount: records.length - unique.length - errors.length };
}
