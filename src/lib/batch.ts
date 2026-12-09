import type { OutcomeKind } from "./outcome";
import { isApplicationStatus, type ApplicationStatus } from "../sm/statuses";

export type BatchCase = {
  id: string;
  eventType: string;
  loanStatus: string;
  taskType: string;
  assistanceChannel: string;
  surveyLocationType: string;
  extraJson: unknown;
  currentStatus: ApplicationStatus;
  expectedOutcome?: OutcomeKind;
  /** Empty CSV `expected_target_status` is null (no suggestion). */
  expectedStatus?: string | null;
  expectedRuleId?: string | null;
};

const OUTCOMES: OutcomeKind[] = [
  "APPLIED",
  "BLOCKED_BY_STATE_MACHINE",
  "NO_CHANGE",
  "NO_SUGGESTION",
  "SKIPPED_BY_GUARD",
  "RULE_ENGINE_ERROR",
];

function asOutcome(value: unknown): OutcomeKind | undefined {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const upper = value.trim().toUpperCase() as OutcomeKind;
  return OUTCOMES.includes(upper) ? upper : undefined;
}

function parseExtra(value: unknown): unknown {
  if (value === null || value === undefined || value === "") return {};
  if (typeof value === "object") return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return {};
    return JSON.parse(trimmed) as unknown;
  }
  return {};
}

function readOptionalString(
  raw: Record<string, unknown>,
  keys: string[],
): string | null | undefined {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(raw, key)) {
      const value = raw[key];
      if (value === null || value === undefined) return null;
      const text = String(value).trim();
      return text === "" ? null : text;
    }
  }
  return undefined;
}

const CORE_OR_META_KEYS = new Set([
  "id",
  "name",
  "note",
  "event_type",
  "eventType",
  "loan_status",
  "loanStatus",
  "task_type",
  "taskType",
  "assistance_channel",
  "assistanceChannel",
  "survey_location_type",
  "surveyLocationType",
  "extra_json",
  "extraJson",
  "extra",
  "current_status",
  "currentStatus",
  "expected_target_status",
  "expected_status",
  "expectedStatus",
  "expected_rule_id",
  "expectedRuleId",
  "expected_outcome",
  "expectedOutcome",
]);

function extraKeysFromRow(raw: Record<string, unknown>): Record<string, unknown> {
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (CORE_OR_META_KEYS.has(key)) continue;
    if (value === null || value === undefined || value === "") continue;
    extras[key] = value;
  }
  return extras;
}

function fromObject(raw: Record<string, unknown>, index: number): BatchCase {
  const current = String(
    raw.current_status ?? raw.currentStatus ?? "",
  ).trim();
  if (!isApplicationStatus(current)) {
    throw new Error(`Row ${index + 1}: unknown current_status "${current}"`);
  }
  const extraFromJson = parseExtra(raw.extra_json ?? raw.extraJson ?? raw.extra);
  const extraObject =
    extraFromJson && typeof extraFromJson === "object" && !Array.isArray(extraFromJson)
      ? (extraFromJson as Record<string, unknown>)
      : {};
  return {
    id: String(raw.id ?? raw.name ?? `row-${index + 1}`),
    eventType: String(raw.event_type ?? raw.eventType ?? ""),
    loanStatus: String(raw.loan_status ?? raw.loanStatus ?? ""),
    taskType: String(raw.task_type ?? raw.taskType ?? ""),
    assistanceChannel: String(raw.assistance_channel ?? raw.assistanceChannel ?? ""),
    surveyLocationType: String(raw.survey_location_type ?? raw.surveyLocationType ?? ""),
    extraJson: { ...extraObject, ...extraKeysFromRow(raw) },
    currentStatus: current,
    expectedOutcome: asOutcome(raw.expected_outcome ?? raw.expectedOutcome),
    expectedStatus: readOptionalString(raw, [
      "expected_target_status",
      "expected_status",
      "expectedStatus",
    ]),
    expectedRuleId: readOptionalString(raw, ["expected_rule_id", "expectedRuleId"]),
  };
}

export function batchRowMatches(
  row: BatchCase,
  actual: { kind: string; suggestedStatus: string | null; fields: { ruleId: unknown } },
): boolean {
  if (row.expectedOutcome !== undefined && actual.kind !== row.expectedOutcome) {
    return false;
  }
  if (row.expectedStatus !== undefined && actual.suggestedStatus !== row.expectedStatus) {
    return false;
  }
  if (row.expectedRuleId !== undefined && row.expectedRuleId !== null) {
    if (String(actual.fields.ruleId ?? "") !== row.expectedRuleId) {
      return false;
    }
  }
  return true;
}

function parseCsv(text: string): Record<string, unknown>[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) {
    throw new Error("CSV needs a header row and at least one data row.");
  }
  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row: Record<string, unknown> = {};
    headers.forEach((header, i) => {
      row[header] = cells[i] ?? "";
    });
    return row;
  });
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out;
}

export function parseBatchText(text: string): BatchCase[] {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Batch file is empty.");
  let rows: Record<string, unknown>[];
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed) as unknown;
    const list = Array.isArray(parsed) ? parsed : [parsed];
    rows = list.map((item, i) => {
      if (!item || typeof item !== "object") {
        throw new Error(`JSON item ${i + 1} is not an object.`);
      }
      return item as Record<string, unknown>;
    });
  } else {
    rows = parseCsv(trimmed);
  }
  return rows.map((row, i) => fromObject(row, i));
}
