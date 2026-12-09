/**
 * ApplicationForm.ApplicationStatus from bravo-onboarding-service
 * ApplicationForm.java at commit 1ab891e7b.
 *
 * Sharia-specific statuses are listed because they belong to the enum, but
 * they are not wired in ApplicationFormSM (this tool ignores the Sharia SM).
 */
export const APPLICATION_STATUSES = [
  "CREATED",
  "LEAD_RESERVED",
  "PENDING",
  "LEAD_PENDING",
  "VERIFIED",
  "ADDRESS_PROVIDED",
  "BASIC_INFO_PROVIDED",
  "VEHICLE_INFO_PROVIDED",
  "VERIFIED_LIVELINESS",
  "VERIFIED_KTP",
  "COMPLETED_INFO",
  "USER_CONFIRMED",
  "CANCEL",
  "CANCELING",
  "SURVEY",
  "APPROVED",
  "REJECTED",
  "DISBURSED",
  "SUBMITTED_SALESTRAX",
  "LEAD_EXPIRED",
  "WAIT_VERIFICATION",
  "SELFIE_PROVIDED",
  "CONSENT_PROVIDED",
  "CUSTOMER_DENIED",
  "CUSTOMER_INPUT",
  "ASSET_VALIDATION",
  "SIMPLE_SURVEY",
  "BANK_ACCOUNT_PROVIDED",
  "CANCELLED_BY_USER",
  "MOVE_TO_BAU",
  "CONTRACT_CREATED",
  "DOCUMENT_PICKED",
  "APPROVAL_IN_PROGRESS",
  "ASSET_LOAN_RESTRUCTURE",
  "GO_LIVE_IN_PROGRESS",
  "GO_LIVE",
  "REJECTED_BLACKLIST_AREA",
  "DONE_GO_LIVE",
  "READY_FOR_GO_LIVE",
  "RESCORING",
  "REPROCESS",
  "LEAD_PROCESSING",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (APPLICATION_STATUSES as readonly string[]).includes(value);
}
