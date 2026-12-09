import { describe, expect, it } from "vitest";
import { createProductionStateMachine } from "../sm/application-form-sm";
import { buildDecisionInput, resolveOutcome } from "./outcome";

const sm = createProductionStateMachine();

describe("resolveOutcome", () => {
  it("returns NO_SUGGESTION when target_status is null", () => {
    const result = resolveOutcome({
      currentStatus: "CREATED",
      rawOutput: { result: { target_status: null, rule_id: "R01" } },
      sm,
    });
    expect(result.kind).toBe("NO_SUGGESTION");
  });

  it("returns SKIPPED_BY_GUARD before the state machine", () => {
    const result = resolveOutcome({
      currentStatus: "LEAD_PENDING",
      rawOutput: {
        result: {
          target_status: "VERIFIED",
          skip_when_current_in: ["LEAD_PENDING", "VERIFIED"],
        },
      },
      sm,
    });
    expect(result.kind).toBe("SKIPPED_BY_GUARD");
  });

  it("returns APPLIED when the move is allowed", () => {
    const result = resolveOutcome({
      currentStatus: "CREATED",
      rawOutput: { result: { target_status: "VERIFIED" } },
      sm,
    });
    expect(result.kind).toBe("APPLIED");
  });

  it("returns BLOCKED_BY_STATE_MACHINE when the move is not allowed", () => {
    const result = resolveOutcome({
      currentStatus: "CREATED",
      rawOutput: { result: { target_status: "APPROVED" } },
      sm,
    });
    expect(result.kind).toBe("BLOCKED_BY_STATE_MACHINE");
    expect(result.fromTo).toEqual({ from: "CREATED", to: "APPROVED" });
  });

  it("returns NO_CHANGE when suggested equals current", () => {
    const result = resolveOutcome({
      currentStatus: "SURVEY",
      rawOutput: { result: { target_status: "SURVEY" } },
      sm,
    });
    expect(result.kind).toBe("NO_CHANGE");
  });
});

describe("buildDecisionInput", () => {
  it("omits current status and named fields win over extras", () => {
    const input = buildDecisionInput({
      eventType: "STATUS_CHANGED",
      loanStatus: "approved",
      taskType: "",
      assistanceChannel: "BRANCH",
      surveyLocationType: "",
      extraJson: {
        current_status: "CREATED",
        assistance_channel: "ONLINE",
        other: 1,
      },
    });
    expect(input).toEqual({
      other: 1,
      event_type: "STATUS_CHANGED",
      loan_status: "approved",
      assistance_channel: "BRANCH",
    });
    expect("task_type" in input).toBe(false);
  });
});
