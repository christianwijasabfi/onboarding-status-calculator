import type { ApplicationStatus } from "../sm/statuses";

export type LoraSample = {
  id: string;
  label: string;
  currentStatus: ApplicationStatus;
  event: Record<string, unknown>;
};

function statusEvent(
  documentStatus: string,
  extraValues: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    subject: "lora.loan.status_changed",
    timestamp: "2026-12-09T10:00:00Z",
    values: {
      document_status: documentStatus,
      ...extraValues,
    },
    tenant_values: {},
  };
}

export const LORA_SAMPLES: LoraSample[] = [
  {
    id: "status-new",
    label: "Status changed → new",
    currentStatus: "LEAD_PENDING",
    event: statusEvent("new"),
  },
  {
    id: "status-pre-qualified-branch",
    label: "Status changed → pre_qualified (branch)",
    currentStatus: "USER_CONFIRMED",
    event: {
      subject: "lora.loan.status_changed",
      timestamp: "2026-12-09T10:00:00Z",
      tenant_values: {
        source: "tenant-default",
      },
      values: {
        document_status: "pre_qualified",
        survey_location_type: "branch",
        customer: {
          full_name: "Sample Customer",
          mobile_number: "080000000000",
        },
      },
      document_data: {
        license_plate_reservation: true,
      },
    },
  },
  {
    id: "status-pre-qualified-home",
    label: "Status changed → pre_qualified (home)",
    currentStatus: "USER_CONFIRMED",
    event: statusEvent("pre_qualified", { survey_location_type: "home" }),
  },
  {
    id: "status-pre-qualified-virtual",
    label: "Status changed → pre_qualified (virtual)",
    currentStatus: "USER_CONFIRMED",
    event: statusEvent("pre_qualified", { survey_location_type: "virtual" }),
  },
  {
    id: "status-pre-approved",
    label: "Status changed → pre_approved",
    currentStatus: "SURVEY",
    event: statusEvent("pre_approved"),
  },
  {
    id: "status-approved",
    label: "Status changed → approved",
    currentStatus: "SURVEY",
    event: statusEvent("approved"),
  },
  {
    id: "status-live",
    label: "Status changed → live",
    currentStatus: "GO_LIVE",
    event: statusEvent("live"),
  },
  {
    id: "status-disbursed",
    label: "Status changed → disbursed",
    currentStatus: "DONE_GO_LIVE",
    event: statusEvent("disbursed"),
  },
  {
    id: "status-canceled",
    label: "Status changed → canceled",
    currentStatus: "SURVEY",
    event: statusEvent("canceled"),
  },
  {
    id: "status-rejected",
    label: "Status changed → rejected",
    currentStatus: "SURVEY",
    event: statusEvent("rejected"),
  },
  {
    id: "status-expired",
    label: "Status changed → expired",
    currentStatus: "LEAD_PENDING",
    event: statusEvent("expired"),
  },
  {
    id: "channel-changed",
    label: "Assistance channel changed → ONLINE",
    currentStatus: "LEAD_PENDING",
    event: {
      subject: "events.ndf4w.internal.e7255e00-9a97-4af2-b36c-5abfb66f81be.assistance_channel_changed",
      timestamp: "2026-12-09T10:00:00Z",
      values: { assistance_channel: "ONLINE" },
      tenant_values: {},
    },
  },
  {
    id: "submission-date-changed",
    label: "Submission date changed",
    currentStatus: "VERIFIED",
    event: {
      subject: "lora.loan.submission_date_changed",
      timestamp: "2026-12-09T10:00:00Z",
      values: { submission_date: "2026-12-09T10:00:00Z" },
      tenant_values: {},
    },
  },
  {
    id: "task-created-collab",
    label: "Task created → COLLABORATION_FORM",
    currentStatus: "LEAD_PENDING",
    event: {
      subject: "lora.task.created",
      timestamp: "2026-12-09T10:00:00Z",
      values: { task_type: "COLLABORATION_FORM", task_id: "task-0001" },
      tenant_values: {},
    },
  },
  {
    id: "task-created-other",
    label: "Task created → ENVIRONMENT_CHECK",
    currentStatus: "LEAD_PENDING",
    event: {
      subject: "lora.task.created",
      timestamp: "2026-12-09T10:00:00Z",
      values: { task_type: "ENVIRONMENT_CHECK", task_id: "task-0002" },
      tenant_values: {},
    },
  },
  {
    id: "task-assigned-survey",
    label: "Task assigned → SURVEY",
    currentStatus: "USER_CONFIRMED",
    event: {
      subject: "lora.task.assigned",
      timestamp: "2026-12-09T10:00:00Z",
      values: { task_type: "SURVEY", task_id: "task-0003" },
      tenant_values: {},
    },
  },
  {
    id: "task-assigned-ndf4w",
    label: "Task assigned → NDF4W_SURVEY",
    currentStatus: "USER_CONFIRMED",
    event: {
      subject: "lora.task.assigned",
      timestamp: "2026-12-09T10:00:00Z",
      values: { task_type: "NDF4W_SURVEY", task_id: "task-0004" },
      tenant_values: {},
    },
  },
  {
    id: "task-assigned-other",
    label: "Task assigned → RESURVEY",
    currentStatus: "SURVEY",
    event: {
      subject: "lora.task.assigned",
      timestamp: "2026-12-09T10:00:00Z",
      values: { task_type: "RESURVEY", task_id: "task-0005" },
      tenant_values: {},
    },
  },
  {
    id: "nego-request",
    label: "Nego request",
    currentStatus: "SURVEY",
    event: {
      subject: "lora.loan.nego_request",
      timestamp: "2026-12-09T10:00:00Z",
      values: { nego_status: "REQUESTED" },
      tenant_values: {},
    },
  },
  {
    id: "cancellation-request",
    label: "Cancellation request",
    currentStatus: "SURVEY",
    event: {
      subject: "lora.loan.cancellation_request",
      timestamp: "2026-12-09T10:00:00Z",
      values: { cancellation_reason: "customer_request" },
      tenant_values: {},
    },
  },
];

export const DEFAULT_LORA_SAMPLE_ID = "status-pre-qualified-branch";

export function sampleById(id: string): LoraSample {
  return LORA_SAMPLES.find((sample) => sample.id === id) ?? LORA_SAMPLES[1];
}

export function sampleEventJson(sample: LoraSample): string {
  return JSON.stringify(sample.event, null, 2);
}
