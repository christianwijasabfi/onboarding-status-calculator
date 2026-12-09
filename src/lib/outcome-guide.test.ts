import { describe, expect, it } from "vitest";
import type { OutcomeKind } from "./outcome";
import { OUTCOME_GUIDE, OUTCOME_GUIDE_ROWS, OUTCOME_PROCESS_NOTE } from "./outcome-guide";

const KINDS: OutcomeKind[] = [
  "APPLIED",
  "NO_CHANGE",
  "SKIPPED_BY_GUARD",
  "NO_SUGGESTION",
  "BLOCKED_BY_STATE_MACHINE",
  "RULE_ENGINE_ERROR",
];

describe("outcome explanations", () => {
  it("has an explanation and TRD log value for each outcome", () => {
    expect(OUTCOME_GUIDE_ROWS.map((row) => row.kind).sort()).toEqual([...KINDS].sort());
    for (const kind of KINDS) {
      const row = OUTCOME_GUIDE[kind];
      expect(row.kind).toBe(kind);
      expect(row.logValue.length).toBeGreaterThan(0);
      expect(row.summary).toContain(OUTCOME_PROCESS_NOTE);
      expect(row.summary).toContain("application_form_lora_event_log.outcome");
      expect(row.summary).toContain(row.logValue);
      expect(row.detail.length).toBeGreaterThan(20);
    }
  });

  it("maps calculator labels to TRD log values", () => {
    expect(OUTCOME_GUIDE.APPLIED.logValue).toBe("APPLIED");
    expect(OUTCOME_GUIDE.NO_CHANGE.logValue).toBe("SKIPPED_BY_GUARD");
    expect(OUTCOME_GUIDE.SKIPPED_BY_GUARD.logValue).toBe("SKIPPED_BY_GUARD");
    expect(OUTCOME_GUIDE.NO_SUGGESTION.logValue).toBe("IGNORED_BY_FILTER");
    expect(OUTCOME_GUIDE.BLOCKED_BY_STATE_MACHINE.logValue).toBe("BLOCKED_BY_STATE_MACHINE");
    expect(OUTCOME_GUIDE.RULE_ENGINE_ERROR.logValue).toBe("RULE_ENGINE_ERROR");
  });
});
