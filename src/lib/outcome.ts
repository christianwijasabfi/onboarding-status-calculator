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
  let cleaned = String(key ?? "");
  if (cleaned.startsWith("$.")) cleaned = cleaned.slice(2);
  else if (cleaned.startsWith("$")) cleaned = cleaned.replace(/^\$\.?/, "");
  return cleaned.replace(/\./g, "_");
}

export type FlattenDrop = { key: string; reason: "array" | "null" };

export type FlattenCollision = {
  key: string;
  winner: unknown;
  losers: unknown[];
};

export type FlattenResult = {
  map: Record<string, unknown>;
  dropped: FlattenDrop[];
  collisions: FlattenCollision[];
};

function recordCollision(
  collisions: FlattenCollision[],
  key: string,
  previous: unknown,
  winner: unknown,
) {
  if (Object.is(previous, winner)) return;
  const existing = collisions.find((item) => item.key === key);
  if (existing) {
    existing.losers.push(existing.winner);
    existing.winner = winner;
  } else {
    collisions.push({ key, winner, losers: [previous] });
  }
}

function assignFlattened(
  map: Record<string, unknown>,
  collisions: FlattenCollision[],
  path: string,
  value: unknown,
) {
  if (path in map) {
    recordCollision(collisions, path, map[path], value);
  }
  map[path] = value;
}

function joinFlattenPath(prefix: string, segment: string): string {
  if (!prefix) return segment;
  if (!segment) return prefix;
  return `${prefix}_${segment}`;
}

/**
 * Flatten nested objects to `path_joined_with_underscores`. Arrays and nulls
 * are dropped. A leading `$.` on a key is stripped. A real top-level key wins
 * over a nested path that flattens to the same name.
 */
export function flattenToKeyMap(value: unknown, prefix = ""): FlattenResult {
  const map: Record<string, unknown> = {};
  const dropped: FlattenDrop[] = [];
  const collisions: FlattenCollision[] = [];

  function walk(node: unknown, path: string) {
    if (node === null || node === undefined) {
      if (path) dropped.push({ key: path, reason: "null" });
      return;
    }
    if (Array.isArray(node)) {
      dropped.push({ key: path || "(root)", reason: "array" });
      return;
    }
    if (typeof node !== "object") {
      if (path) assignFlattened(map, collisions, path, node);
      return;
    }

    const entries = Object.entries(node as Record<string, unknown>);
    for (const [rawKey, child] of entries) {
      const segment = normalizeFlattenKey(rawKey);
      const childPath = joinFlattenPath(path, segment);
      if (child === null || child === undefined) {
        dropped.push({ key: childPath, reason: "null" });
      } else if (Array.isArray(child)) {
        dropped.push({ key: childPath, reason: "array" });
      }
    }
    for (const [rawKey, child] of entries) {
      if (child === null || child === undefined || Array.isArray(child)) continue;
      if (typeof child !== "object") continue;
      const segment = normalizeFlattenKey(rawKey);
      walk(child, joinFlattenPath(path, segment));
    }
    for (const [rawKey, child] of entries) {
      if (child === null || child === undefined || Array.isArray(child)) continue;
      if (typeof child === "object") continue;
      const segment = normalizeFlattenKey(rawKey);
      assignFlattened(map, collisions, joinFlattenPath(path, segment), child);
    }
  }

  walk(value, prefix);
  return { map, dropped, collisions };
}

export function flattenPayload(value: unknown, prefix = ""): Record<string, unknown> {
  return flattenToKeyMap(value, prefix).map;
}

export function mergeFlattenLayers(
  layers: Array<{ source: string; result: FlattenResult }>,
): FlattenResult {
  const map: Record<string, unknown> = {};
  const dropped: FlattenDrop[] = [];
  const collisions: FlattenCollision[] = [];
  for (const layer of layers) {
    dropped.push(...layer.result.dropped);
    collisions.push(...layer.result.collisions);
    for (const [key, value] of Object.entries(layer.result.map)) {
      if (key in map) {
        recordCollision(collisions, key, map[key], value);
      }
      map[key] = value;
    }
  }
  return { map, dropped, collisions };
}

export const CORE_INPUT_KEYS = [
  "event_type",
  "loan_status",
  "task_type",
  "assistance_channel",
  "survey_location_type",
] as const;

export const DEFAULT_DENY_PATTERNS = [
  "name",
  "phone",
  "mobile",
  "nik",
  "email",
  "address",
  "others",
  "catatan",
  "reason",
];

const CORE_INPUT_KEY_SET = new Set<string>(CORE_INPUT_KEYS);

function normalizeDenyKey(key: string): string {
  const text = String(key ?? "");
  return text.startsWith("$.") ? text.slice(2) : text;
}

export function isDeniedInputKey(
  key: string,
  patterns: string[] = DEFAULT_DENY_PATTERNS,
): boolean {
  const normalized = normalizeDenyKey(key);
  if (!normalized) return false;
  if (CORE_INPUT_KEY_SET.has(normalized) || CORE_INPUT_KEY_SET.has(key)) {
    return false;
  }
  const lower = normalized.toLowerCase();
  const tokens = lower.split("_").filter((token) => token.length > 0);
  for (const pattern of patterns) {
    if (pattern == null) continue;
    const p = String(pattern).toLowerCase().trim();
    if (!p) continue;
    if (tokens.includes(p) || lower.endsWith(p)) return true;
  }
  return false;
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
  flattenDropped: FlattenDrop[];
  collisions: FlattenCollision[];
};

function overlayCoreKeys(
  map: Record<string, unknown>,
  named: Record<string, unknown>,
  collisions: FlattenCollision[],
): Record<string, unknown> {
  const merged = { ...map };
  for (const [key, value] of Object.entries(named)) {
    if (key in merged) {
      recordCollision(collisions, key, merged[key], value);
    }
    merged[key] = value;
  }
  delete merged.current_status;
  delete merged.currentStatus;
  return merged;
}

export function buildDecisionInput(fields: {
  eventType: string;
  loanStatus: string;
  taskType: string;
  assistanceChannel: string;
  surveyLocationType: string;
  extraJson: unknown;
}): BuiltDecisionInput {
  const extra = flattenToKeyMap(fields.extraJson);
  const named: Record<string, unknown> = {};
  if (fields.eventType !== "") named.event_type = fields.eventType;
  if (fields.loanStatus !== "") named.loan_status = fields.loanStatus;
  if (fields.taskType !== "") named.task_type = fields.taskType;
  if (fields.assistanceChannel !== "") named.assistance_channel = fields.assistanceChannel;
  if (fields.surveyLocationType !== "") named.survey_location_type = fields.surveyLocationType;
  const collisions = [...extra.collisions];
  const merged = overlayCoreKeys(extra.map, named, collisions);
  const denied = applyInputDenyList(merged);
  return {
    input: denied.input,
    droppedKeys: denied.droppedKeys,
    flattenDropped: extra.dropped,
    collisions,
  };
}

export function convertFlattenObject(
  value: unknown,
  applyDenyList = true,
): BuiltDecisionInput {
  const extra = flattenToKeyMap(value);
  if (!applyDenyList) {
    return {
      input: extra.map,
      droppedKeys: [],
      flattenDropped: extra.dropped,
      collisions: extra.collisions,
    };
  }
  const denied = applyInputDenyList(extra.map);
  return {
    input: denied.input,
    droppedKeys: denied.droppedKeys,
    flattenDropped: extra.dropped,
    collisions: extra.collisions,
  };
}

export const FLATTEN_CONVERTER_SAMPLE = {
  document_status: "pre_qualified",
  survey_location_type: "branch",
  customer: {
    contact: {
      mobile_number: "080000000000",
    },
    full_name: "Sample Customer",
  },
  customer_request: {
    others: "follow-up note",
  },
  catatan: "internal note",
  cancellation_request: {
    reason: "customer_request",
  },
  "$.license_plate_reservation": true,
  tags: ["ignore-me"],
  empty: null,
  extra: "top-level",
  nested_extra: "top-level-wins",
  nested: {
    extra: "nested-loses",
  },
};
