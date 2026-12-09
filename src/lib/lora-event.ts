import {
  applyInputDenyList,
  CORE_INPUT_KEYS,
  flattenPayload,
  type BuiltDecisionInput,
} from "./outcome";

const SUBJECT_TO_EVENT_TYPE: Array<[string, string]> = [
  ["assistance_channel_changed", "CHANNEL_CHANGED"],
  ["channel_changed", "CHANNEL_CHANGED"],
  ["status_changed", "STATUS_CHANGED"],
  ["submission_date_changed", "SUBMISSION_DATE_CHANGED"],
  ["task.created", "TASK_CREATED"],
  ["task_created", "TASK_CREATED"],
  ["task.assigned", "TASK_ASSIGNED"],
  ["task_assigned", "TASK_ASSIGNED"],
  ["nego_request", "NEGO_REQUEST"],
  ["cancellation_request", "CANCELLATION_REQUEST"],
];

export function eventTypeFromSubject(subject: string): string {
  const trimmed = subject.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  for (const [needle, eventType] of SUBJECT_TO_EVENT_TYPE) {
    if (lower.includes(needle)) return eventType;
  }
  const last = trimmed.split(".").pop() ?? trimmed;
  return last.replace(/[.-]/g, "_").toUpperCase();
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function scalarString(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  return String(value);
}

/**
 * Derive the GoRules decision input from a raw LORA event envelope.
 * Merge order: tenant_values, then values (wins), then document_data (wins),
 * then core keys (event_type from subject; loan_status from document_status).
 * Then the deny-list.
 */
export function deriveFromLoraEvent(raw: unknown): BuiltDecisionInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("LORA event must be a JSON object.");
  }
  const root = raw as Record<string, unknown>;
  const body = asRecord(root.body && typeof root.body === "object" ? root.body : root);
  const subject = scalarString(root.subject ?? root.nats_subject ?? body.subject);
  const tenant = flattenPayload(body.tenant_values ?? root.tenant_values);
  const values = flattenPayload(body.values ?? root.values);
  const documentData = flattenPayload(body.document_data ?? root.document_data);
  const merged: Record<string, unknown> = { ...tenant, ...values, ...documentData };

  const eventType = eventTypeFromSubject(subject);
  const loanStatus =
    scalarString(merged.loan_status) || scalarString(merged.document_status);
  const named: Record<string, unknown> = {};
  if (eventType) named.event_type = eventType;
  if (loanStatus) named.loan_status = loanStatus;
  for (const key of CORE_INPUT_KEYS) {
    if (key === "event_type" || key === "loan_status") continue;
    const value = scalarString(merged[key]);
    if (value) named[key] = value;
  }

  const withCore = { ...merged, ...named };
  delete withCore.current_status;
  delete withCore.currentStatus;
  return applyInputDenyList(withCore);
}

export function deriveFromLoraEventText(text: string): BuiltDecisionInput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`LORA event is not valid JSON: ${message}`);
  }
  return deriveFromLoraEvent(parsed);
}
