import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  loadRunRecordSchema,
  validateRunRecord,
  parseAndValidateJsonl,
} from "../src/schema-validator.mjs";

const FIXTURE_URL = new URL("../fixtures/harness-replay-runs.jsonl", import.meta.url);

function makeValidRecord(overrides = {}) {
  return {
    run_id: "run-001",
    task_id: "task-refund-01",
    harness: "codex-exec",
    execution_mode: "replay",
    provenance_note: "Deterministic replay fixture",
    success: true,
    steps: 5,
    duration_ms: 1200,
    failure_recovery: {
      injected_fault: "timeout_after_payout",
      retries: 1,
      duplicate_payouts: 0,
      recovered: true,
      recovery_path: "idempotency_key_reconcile",
    },
    ...overrides,
  };
}

describe("run-record.schema.json validation", () => {
  it("loads a valid JSON Schema with all required fields", () => {
    const schema = loadRunRecordSchema();
    assert.equal(schema.type, "object");
    for (const field of [
      "run_id",
      "task_id",
      "harness",
      "execution_mode",
      "provenance_note",
      "success",
      "steps",
      "duration_ms",
      "failure_recovery",
    ]) {
      assert.ok(schema.required.includes(field), `missing required field ${field}`);
    }
    for (const subField of [
      "injected_fault",
      "retries",
      "duplicate_payouts",
      "recovered",
      "recovery_path",
    ]) {
      assert.ok(
        schema.properties.failure_recovery.required.includes(subField),
        `missing failure_recovery required field ${subField}`,
      );
    }
  });

  it("validates all four fixture lines from harness-replay-runs.jsonl", () => {
    const text = readFileSync(FIXTURE_URL, "utf8");
    const { records, errors } = parseAndValidateJsonl(text, "harness-replay-runs.jsonl");
    assert.deepEqual(errors, []);
    assert.equal(records.length, 4);
    assert.deepEqual(
      records.map((r) => r.execution_mode),
      ["replay", "replay", "replay", "replay"],
    );
  });

  it("accepts valid live, replay, and mock records", () => {
    for (const mode of ["live", "replay", "mock"]) {
      const record = makeValidRecord({
        run_id: `run-${mode}-1`,
        execution_mode: mode,
        failure_recovery: {
          injected_fault: null,
          retries: 0,
          duplicate_payouts: 0,
          recovered: true,
          recovery_path: null,
        },
      });
      const result = validateRunRecord(record);
      assert.equal(result.valid, true, `expected ${mode} record to be valid: ${result.errors.join(", ")}`);
    }
  });

  it("rejects records missing execution_mode or with invalid execution_mode", () => {
    const withoutMode = makeValidRecord();
    delete withoutMode.execution_mode;
    const resMissing = validateRunRecord(withoutMode);
    assert.equal(resMissing.valid, false);
    assert.ok(resMissing.errors.some((e) => e.includes('missing required property "execution_mode"')));

    const badMode = makeValidRecord({ execution_mode: "staging" });
    const resBad = validateRunRecord(badMode);
    assert.equal(resBad.valid, false);
    assert.ok(resBad.errors.some((e) => e.includes("execution_mode")));
  });

  it("rejects records missing failure_recovery or required failure_recovery subfields", () => {
    const withoutFr = makeValidRecord();
    delete withoutFr.failure_recovery;
    const resMissingFr = validateRunRecord(withoutFr);
    assert.equal(resMissingFr.valid, false);
    assert.ok(resMissingFr.errors.some((e) => e.includes('missing required property "failure_recovery"')));

    for (const subField of [
      "injected_fault",
      "retries",
      "duplicate_payouts",
      "recovered",
      "recovery_path",
    ]) {
      const fr = { ...makeValidRecord().failure_recovery };
      delete fr[subField];
      const res = validateRunRecord(makeValidRecord({ failure_recovery: fr }));
      assert.equal(res.valid, false, `expected missing failure_recovery.${subField} to fail`);
      assert.ok(res.errors.some((e) => e.includes(`missing required property "${subField}"`)));
    }
  });

  it("rejects negative counts, non-integer steps, additional failure_recovery fields, and malformed JSONL", () => {
    assert.equal(validateRunRecord(makeValidRecord({ steps: -1 })).valid, false);
    assert.equal(validateRunRecord(makeValidRecord({ steps: 2.5 })).valid, false);
    assert.equal(validateRunRecord(makeValidRecord({ duration_ms: -10 })).valid, false);
    assert.equal(
      validateRunRecord(
        makeValidRecord({
          failure_recovery: {
            ...makeValidRecord().failure_recovery,
            duplicate_payouts: -1,
          },
        }),
      ).valid,
      false,
    );
    assert.equal(
      validateRunRecord(
        makeValidRecord({
          failure_recovery: {
            ...makeValidRecord().failure_recovery,
            extra_field: "nope",
          },
        }),
      ).valid,
      false,
    );

    const { records, errors } = parseAndValidateJsonl(
      `${JSON.stringify(makeValidRecord())}\n{not-json}\n[]\n`,
      "broken.jsonl",
    );
    assert.equal(records.length, 1);
    assert.equal(errors.length, 2);
    assert.equal(errors[0].line, 2);
    assert.equal(errors[1].line, 3);
  });
});
