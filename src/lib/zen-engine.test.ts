import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import exampleBatch from "../samples/example-batch.json";
import exampleDecision from "../samples/example-decision.json";
import { createProductionStateMachine } from "../sm/application-form-sm";
import { batchRowMatches, parseBatchText } from "./batch";
import { buildDecisionInput, resolveOutcome } from "./outcome";
import { evaluateJdm, parseJdmJson } from "./zen-engine";

const sm = createProductionStateMachine();
const downloads = resolve(process.cwd(), "public/downloads");
const zipPath = resolve(downloads, "gorules-lora-status-mapping.zip");
const jsonPath = resolve(downloads, "gorules/lora_status_mapping.json");
const csvPath = resolve(downloads, "gorules/lora_status_mapping.test-cases.csv");

describe("bundled GoRules files", () => {
  it("includes the zip and JSON, and the JSON parses as JDM", () => {
    expect(existsSync(zipPath), zipPath).toBe(true);
    expect(existsSync(jsonPath), jsonPath).toBe(true);
    const text = readFileSync(jsonPath, "utf8");
    const jdm = parseJdmJson(text);
    expect(jdm.nodes?.length).toBeGreaterThan(0);
  });
});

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

  it("evaluates the bundled PoC mapping", async () => {
    const jdm = parseJdmJson(readFileSync(jsonPath, "utf8"));
    const raw = await evaluateJdm(jdm, {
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
      const built = buildDecisionInput({
        eventType: row.eventType,
        loanStatus: row.loanStatus,
        taskType: row.taskType,
        assistanceChannel: row.assistanceChannel,
        surveyLocationType: row.surveyLocationType,
        extraJson: row.extraJson,
      });
      const raw = await evaluateJdm(exampleDecision, built.input);
      const outcome = resolveOutcome({
        currentStatus: row.currentStatus,
        rawOutput: raw,
        sm,
      });
      expect(batchRowMatches(row, outcome), row.id).toBe(true);
    }
  });

  it("parses the PoC CSV including empty expected_target_status", () => {
    const cases = parseBatchText(readFileSync(csvPath, "utf8"));
    expect(cases).toHaveLength(154);
    expect(cases[0].eventType).toBe("ASSISTANCE_CHANNEL_CHANGED");
    expect(cases[0].assistanceChannel).toBe("ONLINE");
    expect(cases[0].expectedStatus).toBe("VERIFIED");
    expect(cases[0].expectedRuleId).toBe("R02");
    expect(cases[0].expectedOutcome).toBe("APPLIED");
    const noSuggestion = cases.find((row) => row.expectedOutcome === "NO_SUGGESTION");
    expect(noSuggestion?.expectedStatus ?? null).toBeNull();
  });

  it("PoC CSV vs zen-engine + ApplicationFormSM", async () => {
    const jdm = parseJdmJson(readFileSync(jsonPath, "utf8"));
    const cases = parseBatchText(readFileSync(csvPath, "utf8"));
    const mismatches: string[] = [];
    for (const row of cases) {
      const built = buildDecisionInput({
        eventType: row.eventType,
        loanStatus: row.loanStatus,
        taskType: row.taskType,
        assistanceChannel: row.assistanceChannel,
        surveyLocationType: row.surveyLocationType,
        extraJson: row.extraJson,
      });
      const raw = await evaluateJdm(jdm, built.input);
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
