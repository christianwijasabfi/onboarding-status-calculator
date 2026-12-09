import { describe, expect, it } from "vitest";
import { createProductionStateMachine } from "../sm/application-form-sm";
import { buildDecisionInput, flattenPayload, resolveOutcome } from "./outcome";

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
    expect(input.input).toEqual({
      other: 1,
      event_type: "STATUS_CHANGED",
      loan_status: "approved",
      assistance_channel: "BRANCH",
    });
    expect("task_type" in input.input).toBe(false);
  });

  it("flattens nested extra keys and drops arrays", () => {
    const input = buildDecisionInput({
      eventType: "STATUS_CHANGED",
      loanStatus: "new",
      taskType: "",
      assistanceChannel: "",
      surveyLocationType: "",
      extraJson: {
        ignored_key: "x",
        nested: { inner: 1 },
        list: [1, 2],
      },
    });
    expect(input.input.ignored_key).toBe("x");
    expect(input.input.nested_inner).toBe(1);
    expect("list" in input.input).toBe(false);
  });

  it("drops deny-list keys after flatten, but never core keys", () => {
    const built = buildDecisionInput({
      eventType: "STATUS_CHANGED",
      loanStatus: "new",
      taskType: "",
      assistanceChannel: "",
      surveyLocationType: "",
      extraJson: {
        "$.customer.email": "a@b.c",
        customer_contact_mobile_number: "0800",
        full_name: "Ada",
        nik: "123",
        home_address: "x",
        phone: "1",
        task_id: "keep-me",
      },
    });
    expect(built.input.task_id).toBe("keep-me");
    expect(built.input.event_type).toBe("STATUS_CHANGED");
    expect(built.droppedKeys.sort()).toEqual(
      [
        "customer_email",
        "customer_contact_mobile_number",
        "full_name",
        "home_address",
        "nik",
        "phone",
      ].sort(),
    );
    expect("nik" in built.input).toBe(false);
  });
});

describe("flattenPayload", () => {
  it("joins nested paths with underscore", () => {
    expect(flattenPayload({ a: { b: "c" } })).toEqual({ a_b: "c" });
  });

  it("strips $. prefixes and drops arrays and nulls", () => {
    expect(
      flattenPayload({
        "$.document_status": "pre_qualified",
        nested: { inner: 1, skip: null, list: [1] },
        tags: ["a"],
      }),
    ).toEqual({ document_status: "pre_qualified", nested_inner: 1 });
  });
});
