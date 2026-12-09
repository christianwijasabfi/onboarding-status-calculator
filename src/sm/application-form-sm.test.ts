import { describe, expect, it, beforeEach } from "vitest";
import {
  ApplicationFormSM,
  StateException,
  type ApplicationForm,
} from "./application-form-sm";
import type { ApplicationStatus } from "./statuses";

/**
 * Port of ApplicationFormSMTest.java (bravo-onboarding-service commit 1ab891e7b).
 *
 * Several Java cases call addTransitions(...) on top of the constructor graph,
 * then build(). That extra chain is part of the Java test, not of production
 * ApplicationFormSM, and is kept here so the port matches the test file.
 */
describe("ApplicationFormSMTest (Java port)", () => {
  let stateMachine: ApplicationFormSM;

  beforeEach(() => {
    stateMachine = new ApplicationFormSM();
  });

  it("updateApplicationWithState", () => {
    const form: ApplicationForm = { status: "CREATED" };
    stateMachine.addTransitions(["CREATED"], ["PENDING"]);
    stateMachine.build();
    const applicationForm = stateMachine.updateApplicationWithState(form.id, form, "PENDING");
    expect(applicationForm.status).toBe("PENDING");
  });

  it("test_UpdateStatus_WithIncorectTransition", () => {
    const form: ApplicationForm = { id: "uuid", status: "CREATED" };
    stateMachine.addTransitions(["CREATED"], ["PENDING"]);
    stateMachine.build();
    expect(() => stateMachine.updateApplicationWithState(form, "APPROVED")).toThrow(
      StateException,
    );
  });

  const positiveTransition: Array<[ApplicationStatus, ApplicationStatus]> = [
    ["CREATED", "PENDING"],
    ["CREATED", "LEAD_PENDING"],
    ["PENDING", "VERIFIED"],
    ["VERIFIED", "ADDRESS_PROVIDED"],
    ["LEAD_PENDING", "VERIFIED"],
    ["LEAD_RESERVED", "LEAD_PENDING"],
    ["ADDRESS_PROVIDED", "BASIC_INFO_PROVIDED"],
    ["BASIC_INFO_PROVIDED", "VERIFIED_LIVELINESS"],
    ["VERIFIED_LIVELINESS", "VERIFIED_KTP"],
    ["VERIFIED_KTP", "COMPLETED_INFO"],
    ["COMPLETED_INFO", "WAIT_VERIFICATION"],
    ["WAIT_VERIFICATION", "USER_CONFIRMED"],
    ["WAIT_VERIFICATION", "CANCEL"],
    ["USER_CONFIRMED", "APPROVED"],
  ];

  function addJavaPositiveChain(sm: ApplicationFormSM): void {
    sm.addTransitions(
      ["CREATED"],
      ["PENDING", "LEAD_PENDING", "LEAD_RESERVED"],
      ["VERIFIED"],
      ["ADDRESS_PROVIDED"],
      ["BASIC_INFO_PROVIDED"],
      ["VERIFIED_LIVELINESS"],
      ["VERIFIED_KTP"],
      ["COMPLETED_INFO"],
      ["USER_CONFIRMED"],
      ["APPROVED"],
    );
  }

  it.each(positiveTransition)(
    "Should Allow these transition: %s -> %s",
    (from, to) => {
      addJavaPositiveChain(stateMachine);
      stateMachine.build();
      const form: ApplicationForm = { status: from };
      const applicationForm = stateMachine.updateApplicationWithState(form, to);
      expect(applicationForm.status).toBe(to);
    },
  );

  it("test_CreateWithGraph", () => {
    stateMachine.addTransition("CREATED", "PENDING");
    stateMachine.addTransition("CREATED", "LEAD_PENDING");
    stateMachine.addTransition("LEAD_PENDING", "APPROVED");
    stateMachine.addTransition("PENDING", "APPROVED");
    stateMachine.addTransition("APPROVED", "PENDING");
    stateMachine.build();

    const case1 = stateMachine.updateApplicationWithState({ id: "1", status: "CREATED" }, "PENDING");
    expect(case1.status).toBe("PENDING");

    const case2 = stateMachine.updateApplicationWithState(
      { id: "2", status: "CREATED" },
      "LEAD_PENDING",
    );
    expect(case2.status).toBe("LEAD_PENDING");

    const case3 = stateMachine.updateApplicationWithState(
      { id: "3", status: "LEAD_PENDING" },
      "APPROVED",
    );
    expect(case3.status).toBe("APPROVED");

    const case4 = stateMachine.updateApplicationWithState({ id: "4", status: "PENDING" }, "APPROVED");
    expect(case4.status).toBe("APPROVED");

    const case5 = stateMachine.updateApplicationWithState({ id: "5", status: "APPROVED" }, "PENDING");
    expect(case5.status).toBe("PENDING");

    expect(() =>
      stateMachine.updateApplicationWithState({ id: "6", status: "CREATED" }, "APPROVED"),
    ).toThrow(StateException);
  });

  const negativeTransition: Array<[ApplicationStatus, ApplicationStatus]> = [
    ["CREATED", "APPROVED"],
    ["CREATED", "USER_CONFIRMED"],
    ["PENDING", "COMPLETED_INFO"],
    ["VERIFIED", "VERIFIED_KTP"],
    ["LEAD_PENDING", "VERIFIED_LIVELINESS"],
  ];

  it.each(negativeTransition)(
    "Should not Allow these transition: %s -> %s",
    (from, to) => {
      stateMachine.addTransitions(
        ["CREATED"],
        ["PENDING", "LEAD_PENDING"],
        ["VERIFIED"],
        ["BASIC_INFO_PROVIDED"],
        ["VERIFIED_LIVELINESS"],
        ["VERIFIED_KTP"],
        ["COMPLETED_INFO"],
        ["USER_CONFIRMED"],
        ["APPROVED"],
      );
      stateMachine.build();
      const form: ApplicationForm = { id: "uuid", status: from };
      expect(() => stateMachine.updateApplicationWithState(form.id, form, to)).toThrow(
        StateException,
      );
      expect(form.status).toBe(from);
    },
  );

  it("test_UpdateStateIgnoreException_WithIncorrectTransition_shouldSuppressException", () => {
    const actualForm: ApplicationForm = { id: "uuid", status: "CREATED" };
    stateMachine.addTransitions(["CREATED"], ["PENDING"]);
    stateMachine.build();
    const updatedForm = stateMachine.updateApplicationStateIgnoreException(actualForm, "APPROVED");
    expect(updatedForm.status).toBe(actualForm.status);
  });

  it("test_TransitionSubmittedSalestraxToSurvey_shouldSuccess", () => {
    const form: ApplicationForm = { id: "uuid", status: "SUBMITTED_SALESTRAX" };
    stateMachine.build();
    const updatedForm = stateMachine.updateApplicationWithState(form, "SURVEY");
    expect(updatedForm.status).toBe(form.status);
    expect(updatedForm.status).toBe("SURVEY");
  });

  it("Should allow ndf2w status transition", () => {
    let form: ApplicationForm = { status: "LEAD_PENDING" };
    stateMachine.build();
    form = stateMachine.updateApplicationWithState(form, "VERIFIED");
    expect(form.status).toBe("VERIFIED");
    form = stateMachine.updateApplicationWithState(form, "VEHICLE_INFO_PROVIDED");
    expect(form.status).toBe("VEHICLE_INFO_PROVIDED");
    form = stateMachine.updateApplicationWithState(form, "BASIC_INFO_PROVIDED");
    expect(form.status).toBe("BASIC_INFO_PROVIDED");
    form = stateMachine.updateApplicationWithState(form, "COMPLETED_INFO");
    expect(form.status).toBe("COMPLETED_INFO");
    form = stateMachine.updateApplicationWithState(form, "USER_CONFIRMED");
    expect(form.status).toBe("USER_CONFIRMED");
    form = stateMachine.updateApplicationWithState(form, "SURVEY");
    expect(form.status).toBe("SURVEY");
    form = stateMachine.updateApplicationWithState(form, "APPROVAL_IN_PROGRESS");
    expect(form.status).toBe("APPROVAL_IN_PROGRESS");
    form = stateMachine.updateApplicationWithState(form, "APPROVED");
    expect(form.status).toBe("APPROVED");
    form = stateMachine.updateApplicationWithState(form, "GO_LIVE_IN_PROGRESS");
    expect(form.status).toBe("GO_LIVE_IN_PROGRESS");
    form = stateMachine.updateApplicationWithState(form, "GO_LIVE");
    expect(form.status).toBe("GO_LIVE");
  });

  it("Should allow basic ndf4w status transition", () => {
    let form: ApplicationForm = { status: "LEAD_PENDING" };
    stateMachine.build();
    form = stateMachine.updateApplicationWithState(form, "VERIFIED");
    expect(form.status).toBe("VERIFIED");
    form = stateMachine.updateApplicationWithState(form, "ADDRESS_PROVIDED");
    expect(form.status).toBe("ADDRESS_PROVIDED");
    form = stateMachine.updateApplicationWithState(form, "BASIC_INFO_PROVIDED");
    expect(form.status).toBe("BASIC_INFO_PROVIDED");
    form = stateMachine.updateApplicationWithState(form, "COMPLETED_INFO");
    expect(form.status).toBe("COMPLETED_INFO");
    form = stateMachine.updateApplicationWithState(form, "USER_CONFIRMED");
    expect(form.status).toBe("USER_CONFIRMED");
    form = stateMachine.updateApplicationWithState(form, "SURVEY");
    expect(form.status).toBe("SURVEY");
    form = stateMachine.updateApplicationWithState(form, "APPROVAL_IN_PROGRESS");
    expect(form.status).toBe("APPROVAL_IN_PROGRESS");
    form = stateMachine.updateApplicationWithState(form, "APPROVED");
    expect(form.status).toBe("APPROVED");
    form = stateMachine.updateApplicationWithState(form, "GO_LIVE_IN_PROGRESS");
    expect(form.status).toBe("GO_LIVE_IN_PROGRESS");
    form = stateMachine.updateApplicationWithState(form, "GO_LIVE");
    expect(form.status).toBe("GO_LIVE");
  });

  it.each(positiveTransition)(
    "Should Allow valid transition via ignoreException: %s -> %s",
    (from, to) => {
      stateMachine.addTransitions(
        ["CREATED"],
        ["PENDING", "LEAD_PENDING"],
        ["VERIFIED"],
        ["BASIC_INFO_PROVIDED"],
        ["VERIFIED_LIVELINESS"],
        ["VERIFIED_KTP"],
        ["COMPLETED_INFO"],
        ["USER_CONFIRMED"],
        ["APPROVED"],
      );
      stateMachine.build();
      const form: ApplicationForm = { id: "uuid", status: from };
      stateMachine.updateApplicationStateIgnoreException(form, to);
      expect(form.status).toBe(to);
    },
  );
});
