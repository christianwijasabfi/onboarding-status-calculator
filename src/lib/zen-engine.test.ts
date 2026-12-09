import { describe, expect, it } from "vitest";
import bae4784Csv from "../samples/bae-4784-poc-cases.csv?raw";
import bae4784 from "../samples/bae-4784-poc-mapping.json";
import exampleDecision from "../samples/example-decision.json";
import exampleBatch from "../samples/example-batch.json";
import { createProductionStateMachine } from "../sm/application-form-sm";
import { batchRowMatches, parseBatchText } from "./batch";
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

  it("evaluates the BAE-4784 PoC mapping", async () => {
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
      expect(batchRowMatches(row, outcome), row.id).toBe(true);
    }
  });

  it("parses the PoC CSV columns including empty expected_target_status", () => {
    const cases = parseBatchText(bae4784Csv);
    expect(cases).toHaveLength(149);
    expect(cases[0].eventType).toBe("CHANNEL_CHANGED");
    expect(cases[0].assistanceChannel).toBe("ONLINE");
    expect(cases[0].expectedStatus).toBe("VERIFIED");
    expect(cases[0].expectedRuleId).toBe("R02");
    expect(cases[0].expectedOutcome).toBe("APPLIED");
    const noSuggestion = cases.find((row) => row.expectedOutcome === "NO_SUGGESTION");
    expect(noSuggestion?.expectedStatus ?? null).toBeNull();
  });

  it("BAE-4784 PoC CSV vs zen-engine + ApplicationFormSM", async () => {
    const cases = parseBatchText(bae4784Csv);
    const mismatches: string[] = [];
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
      if (!batchRowMatches(row, outcome)) {
        mismatches.push(
          `${row.id} event=${row.eventType} loan=${row.loanStatus} task=${row.taskType} channel=${row.assistanceChannel} survey=${row.surveyLocationType} current=${row.currentStatus} expected=${row.expectedOutcome}/${row.expectedStatus}/${row.expectedRuleId} actual=${outcome.kind}/${outcome.suggestedStatus}/${String(outcome.fields.ruleId)}`,
        );
      }
    }
    expect(mismatches, mismatches.join("\n")).toEqual([]);
  });
});
