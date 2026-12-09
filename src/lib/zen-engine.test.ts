import { describe, expect, it } from "vitest";
import bae4784 from "../samples/bae-4784-draft-mapping.json";
import exampleDecision from "../samples/example-decision.json";
import baeBatch from "../samples/bae-4784-batch.json";
import exampleBatch from "../samples/example-batch.json";
import { createProductionStateMachine } from "../sm/application-form-sm";
import { parseBatchText } from "./batch";
import { buildDecisionInput, resolveOutcome } from "./outcome";
import { evaluateJdm, parseJdmJson } from "./zen-engine";

const sm = createProductionStateMachine();

describe("GoRules zen-engine 2.1.12", () => {
  it("rejects invalid JSON", () => {
    expect(() => parseJdmJson("{")).toThrow(/Not valid JSON/);
  });

  it("rejects JSON that is not a JDM graph", () => {
    expect(() => parseJdmJson('{"foo":1}')).toThrow(/nodes array/);
  });

  it("evaluates the example decision table", async () => {
    const raw = await evaluateJdm(exampleDecision, {
      event_type: "status_changed",
      loan_status: "approved",
    });
    const result = (raw as { result: { target_status: string; rule_id: string } }).result;
    expect(result.target_status).toBe("APPROVED");
    expect(result.rule_id).toBe("EX01");
  });

  it("evaluates the BAE-4784 draft mapping (proposal)", async () => {
    const raw = await evaluateJdm(bae4784, {
      event_type: "STATUS_CHANGED",
      loan_status: "approved",
    });
    const result = (raw as { result: { target_status: string; rule_id: string } }).result;
    expect(result.target_status).toBe("APPROVED");
    expect(result.rule_id).toBe("R08");
  });
});

describe("bundled batch files vs zen-engine", () => {
  it("example batch matches expected outcomes", async () => {
    const cases = parseBatchText(JSON.stringify(exampleBatch));
    for (const row of cases) {
      const input = buildDecisionInput({
        eventType: row.eventType,
        loanStatus: row.loanStatus,
        taskType: row.taskType,
        assistanceChannel: row.assistanceChannel,
        surveyLocationType: row.surveyLocationType,
        extraJson: row.extraJson,
      });
      const raw = await evaluateJdm(exampleDecision, input);
      const outcome = resolveOutcome({
        currentStatus: row.currentStatus,
        rawOutput: raw,
        sm,
      });
      expect(outcome.kind, row.id).toBe(row.expectedOutcome);
      if (row.expectedStatus) {
        expect(outcome.suggestedStatus, row.id).toBe(row.expectedStatus);
      }
    }
  });

  it("BAE-4784 batch matches expected outcomes", async () => {
    const cases = parseBatchText(JSON.stringify(baeBatch));
    for (const row of cases) {
      const input = buildDecisionInput({
        eventType: row.eventType,
        loanStatus: row.loanStatus,
        taskType: row.taskType,
        assistanceChannel: row.assistanceChannel,
        surveyLocationType: row.surveyLocationType,
        extraJson: row.extraJson,
      });
      const raw = await evaluateJdm(bae4784, input);
      const outcome = resolveOutcome({
        currentStatus: row.currentStatus,
        rawOutput: raw,
        sm,
      });
      expect(outcome.kind, row.id).toBe(row.expectedOutcome);
      if (row.expectedStatus) {
        expect(outcome.suggestedStatus, row.id).toBe(row.expectedStatus);
      }
    }
  });
});
