import type { OutcomeKind } from "./outcome";

export type OutcomeGuideRow = {
  kind: OutcomeKind;
  logValue: string;
  summary: string;
  detail: string;
};

export const OUTCOME_PROCESS_NOTE =
  "This is the onboarding process result (skip guard + ApplicationFormSM check), not a field GoRules returns.";

const LOG_FIELD = "application_form_lora_event_log.outcome";

export const OUTCOME_GUIDE: Record<OutcomeKind, OutcomeGuideRow> = {
  APPLIED: {
    kind: "APPLIED",
    logValue: "APPLIED",
    summary: `${OUTCOME_PROCESS_NOTE} It maps to ${LOG_FIELD} = APPLIED. GoRules suggested target_status, the current status is not in skip_when_current_in, and ApplicationFormSM allows the move, so onboarding writes the target status. Not quarantined.`,
    detail:
      "GoRules suggested target_status, current status is not in skip_when_current_in, and ApplicationFormSM allows current → target, so onboarding writes the target status. Not quarantined.",
  },
  NO_CHANGE: {
    kind: "NO_CHANGE",
    logValue: "SKIPPED_BY_GUARD",
    summary: `${OUTCOME_PROCESS_NOTE} It maps to ${LOG_FIELD} = SKIPPED_BY_GUARD. The form is already at target_status. Status unchanged. Not quarantined.`,
    detail:
      "The form is already at target_status. Status unchanged. Not quarantined.",
  },
  SKIPPED_BY_GUARD: {
    kind: "SKIPPED_BY_GUARD",
    logValue: "SKIPPED_BY_GUARD",
    summary: `${OUTCOME_PROCESS_NOTE} It maps to ${LOG_FIELD} = SKIPPED_BY_GUARD. Current status is in skip_when_current_in. Status unchanged. Not quarantined.`,
    detail:
      "Current status is in skip_when_current_in. Status unchanged. Not quarantined.",
  },
  NO_SUGGESTION: {
    kind: "NO_SUGGESTION",
    logValue: "IGNORED_BY_FILTER",
    summary: `${OUTCOME_PROCESS_NOTE} It maps to ${LOG_FIELD} = IGNORED_BY_FILTER. No rule gave a target (R01, R03, R03B, R06B, R14, R15, R99), or (in onboarding only) the form is unknown or not LORA-routed. Event acked. Not quarantined.`,
    detail:
      "No rule gave a target (R01, R03, R03B, R06B, R14, R15, R99), or (in onboarding only) the form is unknown or not LORA-routed. Event acked. Not quarantined.",
  },
  BLOCKED_BY_STATE_MACHINE: {
    kind: "BLOCKED_BY_STATE_MACHINE",
    logValue: "BLOCKED_BY_STATE_MACHINE",
    summary: `${OUTCOME_PROCESS_NOTE} It maps to ${LOG_FIELD} = BLOCKED_BY_STATE_MACHINE. A target was suggested but ApplicationFormSM has no edge from current status to it. Status unchanged; event quarantined (manual replay).`,
    detail:
      "A target was suggested but ApplicationFormSM has no edge from current status to it. Status unchanged; event quarantined (manual replay).",
  },
  RULE_ENGINE_ERROR: {
    kind: "RULE_ENGINE_ERROR",
    logValue: "RULE_ENGINE_ERROR",
    summary: `${OUTCOME_PROCESS_NOTE} It maps to ${LOG_FIELD} = RULE_ENGINE_ERROR. Onboarding quarantines when the rule engine failed on the last delivery (deliveries 1 and 2 retry), returned a target that is not a status name, or the input builder failed. This calculator simulates JDM evaluation failure; the other onboarding-only cases are not fully simulated.`,
    detail:
      "Onboarding only (not fully simulated): the rule engine failed on the last delivery (deliveries 1 and 2 retry), returned a target that is not a status name, or the input builder failed. Event quarantined. This calculator shows RULE_ENGINE_ERROR when the JDM fails to run.",
  },
};

export const OUTCOME_GUIDE_ROWS: OutcomeGuideRow[] = [
  OUTCOME_GUIDE.APPLIED,
  OUTCOME_GUIDE.NO_CHANGE,
  OUTCOME_GUIDE.SKIPPED_BY_GUARD,
  OUTCOME_GUIDE.NO_SUGGESTION,
  OUTCOME_GUIDE.BLOCKED_BY_STATE_MACHINE,
  OUTCOME_GUIDE.RULE_ENGINE_ERROR,
];
