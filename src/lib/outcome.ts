import type { ApplicationFormSM } from "../sm/application-form-sm";
import { isApplicationStatus, type ApplicationStatus } from "../sm/statuses";

export const DEFAULT_STATUS_FIELD = "target_status";

export type OutcomeKind =
  | "APPLIED"
  | "BLOCKED_BY_STATE_MACHINE"
  | "NO_CHANGE"
  | "NO_SUGGESTION"
  | "SKIPPED_BY_GUARD"
  | "RULE_ENGINE_ERROR";

export const EMPTY_FIELDS: DecisionFields = {
  suggestedStatus: null,
  ruleId: null,
  reason: null,
  ruleVersion: null,
  skipWhenCurrentIn: [],
  extras: {},
};

export type DecisionFields = {
  suggestedStatus: string | null;
  ruleId: unknown;
  reason: unknown;
  ruleVersion: unknown;
  skipWhenCurrentIn: string[];
  extras: Record<string, unknown>;
};

export type ResolveResult = {
  kind: OutcomeKind;
  currentStatus: ApplicationStatus;
  suggestedStatus: string | null;
  fromTo?: { from: ApplicationStatus; to: string };
  allowedFromCurrent: ApplicationStatus[];
  fields: DecisionFields;
};

export function readResultObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  if (obj.result && typeof obj.result === "object" && !Array.isArray(obj.result)) {
    return obj.result as Record<string, unknown>;
  }
  return obj;
}

function asStatusString(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" || trimmed === "null" ? null : trimmed;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return null;
}

function asStringList(value: unknown): string[] {
  if (value === null || value === undefined || value === "") return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).filter(Boolean);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "null") return [];
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) return parsed.map((item) => String(item));
    } catch {
      return trimmed
        .split(",")
        .map((part) => part.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    }
  }
  return [];
}

const KNOWN_OUTPUT_FIELDS = new Set([
  "rule_id",
  "reason",
  "rule_version",
  "skip_when_current_in",
]);

export function extractDecisionFields(
  raw: unknown,
  statusField: string = DEFAULT_STATUS_FIELD,
): DecisionFields {
  const result = readResultObject(raw);
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(result)) {
    if (key === statusField || KNOWN_OUTPUT_FIELDS.has(key)) continue;
    if (value === null || value === undefined || value === "") continue;
    extras[key] = value;
  }
  return {
    suggestedStatus: asStatusString(result[statusField]),
    ruleId: result.rule_id ?? null,
    reason: result.reason ?? null,
    ruleVersion: result.rule_version ?? null,
    skipWhenCurrentIn: asStringList(result.skip_when_current_in),
    extras,
  };
}

export function resolveOutcome(options: {
  currentStatus: ApplicationStatus;
  rawOutput: unknown;
  statusField?: string;
  sm: ApplicationFormSM;
}): ResolveResult {
  const statusField = options.statusField ?? DEFAULT_STATUS_FIELD;
  const fields = extractDecisionFields(options.rawOutput, statusField);
  const allowedFromCurrent = options.sm.allowedTargets(options.currentStatus);
  const base = {
    currentStatus: options.currentStatus,
    suggestedStatus: fields.suggestedStatus,
    allowedFromCurrent,
    fields,
  };

  if (!fields.suggestedStatus) {
    return { ...base, kind: "NO_SUGGESTION" };
  }

  if (fields.skipWhenCurrentIn.includes(options.currentStatus)) {
    return {
      ...base,
      kind: "SKIPPED_BY_GUARD",
      fromTo: { from: options.currentStatus, to: fields.suggestedStatus },
    };
  }

  if (fields.suggestedStatus === options.currentStatus) {
    return { ...base, kind: "NO_CHANGE" };
  }

  if (
    isApplicationStatus(fields.suggestedStatus) &&
    options.sm.canTransition(options.currentStatus, fields.suggestedStatus)
  ) {
    return { ...base, kind: "APPLIED" };
  }

  return {
    ...base,
    kind: "BLOCKED_BY_STATE_MACHINE",
    fromTo: { from: options.currentStatus, to: fields.suggestedStatus },
  };
}

export function normalizeFlattenKey(key: string): string {
  let cleaned = key;
  if (cleaned.startsWith("$.")) cleaned = cleaned.slice(2);
  else if (cleaned.startsWith("$")) cleaned = cleaned.replace(/^\$\.?/, "");
  return cleaned.replace(/\./g, "_");
}

/**
 * Flatten nested objects to `path_joined_with_underscores`. Arrays and nulls
 * are dropped. A leading `$.` on a key is stripped.
 */
export function flattenPayload(value: unknown, prefix = ""): Record<string, unknown> {
  if (value === null || value === undefined) return {};
  if (Array.isArray(value)) return {};
  if (typeof value !== "object") {
    return prefix ? { [prefix]: value } : {};
  }
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (child === null || child === undefined || Array.isArray(child)) continue;
    const segment = normalizeFlattenKey(key);
    const path = prefix ? `${prefix}_${segment}` : segment;
    if (typeof child === "object") {
      Object.assign(out, flattenPayload(child, path));
    } else {
      out[path] = child;
    }
  }
  return out;
}

export const CORE_INPUT_KEYS = [
  "event_type",
  "loan_status",
  "task_type",
  "assistance_channel",
  "survey_location_type",
] as const;

export const DEFAULT_DENY_PATTERNS = ["name", "phone", "mobile", "nik", "email", "address"];

const CORE_INPUT_KEY_SET = new Set<string>(CORE_INPUT_KEYS);

function normalizeDenyKey(key: string): string {
  return key.startsWith("$.") ? key.slice(2) : key;
}

export function isDeniedInputKey(
  key: string,
  patterns: string[] = DEFAULT_DENY_PATTERNS,
): boolean {
  const normalized = normalizeDenyKey(key);
  if (CORE_INPUT_KEY_SET.has(normalized) || CORE_INPUT_KEY_SET.has(key)) {
    return false;
  }
  const lower = normalized.toLowerCase();
  const tokens = lower.split("_").filter(Boolean);
  return patterns.some((pattern) => {
    const p = pattern.toLowerCase();
    return tokens.includes(p) || lower.endsWith(p);
  });
}

export function applyInputDenyList(
  input: Record<string, unknown>,
  patterns: string[] = DEFAULT_DENY_PATTERNS,
): { input: Record<string, unknown>; droppedKeys: string[] } {
  const droppedKeys: string[] = [];
  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (isDeniedInputKey(key, patterns)) {
      droppedKeys.push(key);
    } else {
      kept[key] = value;
    }
  }
  droppedKeys.sort();
  return { input: kept, droppedKeys };
}

export type BuiltDecisionInput = {
  input: Record<string, unknown>;
  droppedKeys: string[];
};

export function buildDecisionInput(fields: {
  eventType: string;
  loanStatus: string;
  taskType: string;
  assistanceChannel: string;
  surveyLocationType: string;
  extraJson: unknown;
}): BuiltDecisionInput {
  const extra = flattenPayload(fields.extraJson);
  const named: Record<string, unknown> = {};
  if (fields.eventType !== "") named.event_type = fields.eventType;
  if (fields.loanStatus !== "") named.loan_status = fields.loanStatus;
  if (fields.taskType !== "") named.task_type = fields.taskType;
  if (fields.assistanceChannel !== "") named.assistance_channel = fields.assistanceChannel;
  if (fields.surveyLocationType !== "") named.survey_location_type = fields.surveyLocationType;
  const merged = { ...extra, ...named };
  delete merged.current_status;
  delete merged.currentStatus;
  return applyInputDenyList(merged);
}
