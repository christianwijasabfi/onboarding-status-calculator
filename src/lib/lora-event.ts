import {
  applyInputDenyList,
  CORE_INPUT_KEYS,
  flattenToKeyMap,
  mergeFlattenLayers,
  type BuiltDecisionInput,
  type FlattenCollision,
} from "./outcome";

const SUBJECT_TO_EVENT_TYPE: Array<[string, string]> = [
  ["assistance_channel_changed", "ASSISTANCE_CHANNEL_CHANGED"],
  ["channel_changed", "ASSISTANCE_CHANNEL_CHANGED"],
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

export const MISSING_EVENT_TYPE_MESSAGE =
  "event_type is missing. Choose a Sample event, or add a NATS subject field. The LORA body does not include subject.";

export type DeriveLoraEventOptions = {
  /** Used when the JSON has no subject (real LORA bodies). Sample event supplies this. */
  fallbackEventType?: string;
};

export function loraEventTextHasSubject(text: string): boolean {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    const root = parsed as Record<string, unknown>;
    const body = asRecord(root.body && typeof root.body === "object" ? root.body : root);
    return Boolean(scalarString(root.subject ?? root.nats_subject ?? body.subject));
  } catch {
    return false;
  }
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
 * document_data is read for every event type.
 * Collision order: document_data, then tenant_values, then values (wins),
 * then a real top-level key already applied inside each flatten, then core keys.
 * Then the deny-list.
 */
export function deriveFromLoraEvent(
  raw: unknown,
  options: DeriveLoraEventOptions = {},
): BuiltDecisionInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("LORA event must be a JSON object.");
  }
  const root = raw as Record<string, unknown>;
  const body = asRecord(root.body && typeof root.body === "object" ? root.body : root);
  const subject = scalarString(root.subject ?? root.nats_subject ?? body.subject);
  const merged = mergeFlattenLayers([
    { source: "document_data", result: flattenToKeyMap(body.document_data ?? root.document_data) },
    { source: "tenant_values", result: flattenToKeyMap(body.tenant_values ?? root.tenant_values) },
    { source: "values", result: flattenToKeyMap(body.values ?? root.values) },
  ]);

  const eventType =
    eventTypeFromSubject(subject) || scalarString(options.fallbackEventType);
  const loanStatus =
    scalarString(merged.map.loan_status) || scalarString(merged.map.document_status);
  const named: Record<string, unknown> = {};
  if (eventType) named.event_type = eventType;
  if (loanStatus) named.loan_status = loanStatus;
  for (const key of CORE_INPUT_KEYS) {
    if (key === "event_type" || key === "loan_status") continue;
    const value = scalarString(merged.map[key]);
    if (value) named[key] = value;
  }

  const collisions: FlattenCollision[] = [...merged.collisions];
  const withCore = { ...merged.map };
  for (const [key, value] of Object.entries(named)) {
    if (key in withCore && !Object.is(withCore[key], value)) {
      const existing = collisions.find((item) => item.key === key);
      if (existing) {
        existing.losers.push(existing.winner);
        existing.winner = value;
      } else {
        collisions.push({ key, winner: value, losers: [withCore[key]] });
      }
    }
    withCore[key] = value;
  }
  delete withCore.current_status;
  delete withCore.currentStatus;
  const denied = applyInputDenyList(withCore);
  return {
    input: denied.input,
    droppedKeys: denied.droppedKeys,
    flattenDropped: merged.dropped,
    collisions,
  };
}

export function deriveFromLoraEventText(
  text: string,
  options: DeriveLoraEventOptions = {},
): BuiltDecisionInput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`LORA event is not valid JSON: ${message}`);
  }
  const built = deriveFromLoraEvent(parsed, options);
  if (!scalarString(built.input.event_type)) {
    throw new Error(MISSING_EVENT_TYPE_MESSAGE);
  }
  return built;
}
