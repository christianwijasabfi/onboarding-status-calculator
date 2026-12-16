import type { ApplicationStatus } from "../sm/statuses";

/**
 * Places in onboarding master that ask the conventional ApplicationFormSM bean
 * (BootstrapService.applicationFormSM) about a move. Found with grep on
 * `applicationFormSM.allowTransition(`, `.updateApplicationWithState(` and
 * `.updateApplicationStateIgnoreException(` at the commit in ./source.ts.
 * Calls on shariaApplicationFormSM are left out because that is another graph.
 *
 * updateApplicationWithState and updateApplicationStateIgnoreException both go
 * through AbstractSM.updateApplicationWithState, which calls allowTransition
 * (AbstractSM.java line 42). The IgnoreException variant keeps the old status
 * when the move is not allowed, so a new edge turns a silent no-op into a save.
 */
export type CallKind = "allowTransition" | "updateApplicationWithState" | "updateApplicationStateIgnoreException";

export type CallerSite = {
  file: string;
  line: number;
  method: string;
  call: CallKind;
  /** Target statuses this call can ask for, or "dynamic" when the target comes from input. */
  targets: ApplicationStatus[] | "dynamic";
  note: string;
};

const STATUS_IMPL_TARGETS: ApplicationStatus[] = [
  "VERIFIED",
  "VEHICLE_INFO_PROVIDED",
  "COMPLETED_INFO",
  "CANCEL",
  "REJECTED",
  "DISBURSED",
  "SUBMITTED_SALESTRAX",
  "LEAD_EXPIRED",
  "GO_LIVE",
  "DONE_GO_LIVE",
];

export const CALLER_SITES: CallerSite[] = [
  { file: "services/applications/AbstractStatusApplication.java", line: 35, method: "application", call: "allowTransition", targets: STATUS_IMPL_TARGETS, note: "Guard for every StatusApplication.move. Target is the status of the subclass (VerifiedStatusImpl, CancelStatusImpl, and so on). Throws VerifyApplicationFailedException when the move is not allowed." },
  { file: "services/mkyc/MkycServiceImpl.java", line: 233, method: "checkManualVerificationProcess", call: "allowTransition", targets: ["WAIT_VERIFICATION"], note: "Decides whether the form moves to WAIT_VERIFICATION after manual verification." },
  { file: "services/mkyc/MkycServiceImpl.java", line: 234, method: "checkManualVerificationProcess", call: "updateApplicationStateIgnoreException", targets: ["WAIT_VERIFICATION"], note: "The move that follows the check on line 233." },
  { file: "services/mkyc/MkycServiceImpl.java", line: 758, method: "confirmMultiAssetCompany", call: "updateApplicationStateIgnoreException", targets: ["USER_CONFIRMED"], note: "Multi asset company confirm." },
  { file: "services/impl/LoanManagerImpl.java", line: 755, method: "updateApplicationStatus", call: "updateApplicationStateIgnoreException", targets: "dynamic", note: "Target is the newStatus argument from the caller." },
  { file: "services/impl/LoanManagerImpl.java", line: 788, method: "updateApplicationStatusByIds", call: "allowTransition", targets: "dynamic", note: "Create lead identity verification. Target is the newStatus argument; forms that pass the check are updated." },
  { file: "services/impl/LoanManagerImpl.java", line: 973, method: "createLeadsForDigital", call: "updateApplicationStateIgnoreException", targets: ["LEAD_PENDING"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 1195, method: "updateDigitalApplicationStatus", call: "updateApplicationStateIgnoreException", targets: ["LEAD_PENDING"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 1548, method: "checkConfirmApplicationTransition", call: "allowTransition", targets: ["USER_CONFIRMED"], note: "Filters group applications that can be confirmed." },
  { file: "services/impl/LoanManagerImpl.java", line: 1574, method: "checkConfirmApplicationTransition", call: "allowTransition", targets: ["USER_CONFIRMED"], note: "Second confirm check in the same method." },
  { file: "services/impl/LoanManagerImpl.java", line: 1780, method: "handleMkyc", call: "updateApplicationStateIgnoreException", targets: ["WAIT_VERIFICATION"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 1881, method: "confirmAndUploadAgreementToDms", call: "updateApplicationStateIgnoreException", targets: ["USER_CONFIRMED"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 1934, method: "fetchLoanApplicationDetails", call: "allowTransition", targets: ["USER_CONFIRMED"], note: "Rejects the request when the form cannot move to USER_CONFIRMED." },
  { file: "services/impl/LoanManagerImpl.java", line: 3192, method: "processMkycAndSubmitDataToLos", call: "updateApplicationStateIgnoreException", targets: ["USER_CONFIRMED"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 5464, method: "submitListOfLoanInfoForLead", call: "updateApplicationStateIgnoreException", targets: ["LEAD_EXPIRED"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 5488, method: "submitListOfLoanInfoForLead", call: "updateApplicationStateIgnoreException", targets: ["LEAD_EXPIRED"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 10024, method: "rejectBlacklistAreaApplication", call: "updateApplicationStateIgnoreException", targets: ["REJECTED_BLACKLIST_AREA"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 10249, method: "cancelApplication", call: "updateApplicationStateIgnoreException", targets: ["CANCEL"], note: "" },
  { file: "services/impl/LoanManagerImpl.java", line: 10465, method: "processAgentBan", call: "updateApplicationStateIgnoreException", targets: ["CANCEL"], note: "" },
  { file: "nats/lora/LoraApplicationFormStatusService.java", line: 109, method: "applyDecision", call: "allowTransition", targets: "dynamic", note: "LORA status event. Target comes from the rule decision. Not allowed means BLOCKED_BY_STATE_MACHINE." },
  { file: "nats/lora/LoraApplicationFormStatusService.java", line: 121, method: "applyDecision", call: "updateApplicationWithState", targets: "dynamic", note: "The save after the check on line 109 (not used for CANCEL)." },
  { file: "nats/lora/LoraApplicationFormStatusService.java", line: 179, method: "applyDocumentStatus", call: "allowTransition", targets: "dynamic", note: "LORA document_status event. Target is parsed from document_status. Not allowed throws IllegalArgumentException." },
  { file: "nats/lora/LoraApplicationFormStatusService.java", line: 195, method: "applyDocumentStatus", call: "updateApplicationWithState", targets: "dynamic", note: "The save after the check on line 179 (not used for CANCEL)." },
  { file: "nats/lora/LoraApplicationFormStatusService.java", line: 235, method: "transitionToCancelAndPublish", call: "allowTransition", targets: ["CANCEL"], note: "LORA cancel path." },
  { file: "nats/lora/LoraApplicationFormStatusService.java", line: 267, method: "transitionToCancelAndPublish", call: "updateApplicationWithState", targets: ["CANCEL"], note: "Used when CancelPostSubmission is not wired or the form has no user." },
  { file: "scheduler/ApplicationAutoExpiryScheduler.java", line: 76, method: "execute", call: "updateApplicationStateIgnoreException", targets: ["LEAD_EXPIRED"], note: "Auto expiry job." },
  { file: "services/los/BpmServiceImpl.java", line: 243, method: "transferNewApplication", call: "updateApplicationStateIgnoreException", targets: ["USER_CONFIRMED"], note: "" },
  { file: "services/los/BpmServiceImpl.java", line: 329, method: "transferMultiAssetApplication", call: "updateApplicationStateIgnoreException", targets: ["USER_CONFIRMED"], note: "" },
  { file: "services/los/BpmServiceImpl.java", line: 1779, method: "rollbackStatus", call: "updateApplicationStateIgnoreException", targets: "dynamic", note: "Target is the last status before LEAD_EXPIRED, read from status history." },
  { file: "services/impl/DigitalLoanManagerImpl.java", line: 593, method: "createLeadsForDigitalV4", call: "updateApplicationStateIgnoreException", targets: ["LEAD_PENDING"], note: "" },
  { file: "services/impl/MultiAssetLoanManagerImpl.java", line: 761, method: "additionalUpdateStatusByApplicationType", call: "updateApplicationStateIgnoreException", targets: ["COMPLETED_INFO"], note: "" },
  { file: "services/impl/MultiAssetLoanManagerImpl.java", line: 1426, method: "cancelApplicationFormForPartnership", call: "updateApplicationStateIgnoreException", targets: ["CANCEL"], note: "" },
  { file: "services/impl/MultiAssetLoanManagerImpl.java", line: 1628, method: "handleUpdateStatus", call: "updateApplicationStateIgnoreException", targets: "dynamic", note: "Target is the applicationStatus argument (multi asset status update)." },
  { file: "services/impl/AssistanceLoanManagerImpl.java", line: 628, method: "updatePersonalInfo", call: "updateApplicationStateIgnoreException", targets: ["COMPLETED_INFO"], note: "" },
  { file: "services/impl/AssistanceLoanManagerImpl.java", line: 732, method: "updateKtpInformation", call: "updateApplicationStateIgnoreException", targets: ["BASIC_INFO_PROVIDED"], note: "" },
  { file: "services/impl/ShariaLoanManagerImpl.java", line: 1630, method: "processMkycAndSubmitDataToLos", call: "updateApplicationStateIgnoreException", targets: ["USER_CONFIRMED"], note: "Inside the Sharia loan manager, but this call uses the conventional applicationFormSM." },
  { file: "services/reprocess/ReprocessServiceImpl.java", line: 109, method: "updateReprocess", call: "updateApplicationStateIgnoreException", targets: ["RESCORING"], note: "" },
  { file: "services/reprocess/ReprocessServiceImpl.java", line: 142, method: "updateApplicationStatus", call: "updateApplicationStateIgnoreException", targets: ["VERIFIED", "LEAD_PENDING"], note: "Target from getReprocessApplicationStatus: VERIFIED or LEAD_PENDING." },
  { file: "services/ro/RoServiceImpl.java", line: 293, method: "cancelRoLoan", call: "updateApplicationStateIgnoreException", targets: ["CANCEL"], note: "" },
  { file: "services/v4/application/ApplicationCompanyV4ServiceImpl.java", line: 103, method: "createCorporateLead", call: "updateApplicationStateIgnoreException", targets: ["LEAD_PENDING"], note: "" },
  { file: "services/createlead/AbstractCreateLead.java", line: 935, method: "updateApplicationStatus", call: "updateApplicationStateIgnoreException", targets: "dynamic", note: "Target is the status argument." },
  { file: "services/createlead/GeneralLeadsService.java", line: 636, method: "updateApplicationStatusToVerified", call: "updateApplicationStateIgnoreException", targets: ["VERIFIED"], note: "" },
  { file: "services/licenseplate/LicensePlateServiceImpl.java", line: 374, method: "updateLeadStatus", call: "updateApplicationStateIgnoreException", targets: "dynamic", note: "Target is the status argument." },
  { file: "services/applications/VerifiedStatusImpl.java", line: 66, method: "move", call: "updateApplicationStateIgnoreException", targets: ["VERIFIED"], note: "" },
  { file: "services/applications/VehicleInfoProvidedStatusImpl.java", line: 46, method: "move", call: "updateApplicationStateIgnoreException", targets: ["VEHICLE_INFO_PROVIDED"], note: "" },
  { file: "services/applications/CompleteInfoStatusImpl.java", line: 104, method: "move", call: "updateApplicationStateIgnoreException", targets: ["COMPLETED_INFO"], note: "" },
  { file: "services/applications/CancelStatusImpl.java", line: 82, method: "move", call: "updateApplicationStateIgnoreException", targets: ["CANCEL"], note: "" },
  { file: "services/applications/CancelPostSubmissionStatusImpl.java", line: 57, method: "move", call: "updateApplicationStateIgnoreException", targets: ["CANCEL"], note: "" },
  { file: "services/applications/RejectedStatusImpl.java", line: 47, method: "move", call: "updateApplicationStateIgnoreException", targets: ["REJECTED"], note: "" },
  { file: "services/applications/LeadExpiredStatusImpl.java", line: 45, method: "move", call: "updateApplicationStateIgnoreException", targets: ["LEAD_EXPIRED"], note: "" },
  { file: "services/applications/DisbursedStatusImpl.java", line: 41, method: "move", call: "updateApplicationStateIgnoreException", targets: ["DISBURSED"], note: "" },
  { file: "services/applications/SubmittedSalestraxStatusImpl.java", line: 36, method: "move", call: "updateApplicationStateIgnoreException", targets: ["SUBMITTED_SALESTRAX"], note: "" },
  { file: "services/applications/GoLiveStatusImpl.java", line: 52, method: "move", call: "updateApplicationStateIgnoreException", targets: ["GO_LIVE"], note: "" },
  { file: "services/applications/DoneGoLiveStatusImpl.java", line: 36, method: "move", call: "updateApplicationStateIgnoreException", targets: ["DONE_GO_LIVE"], note: "" },
];

function compareSites(a: CallerSite, b: CallerSite): number {
  return a.file.localeCompare(b.file) || a.line - b.line;
}

/** Call sites whose fixed target list includes `to`, sorted by file and line. */
export function fixedCallersFor(to: ApplicationStatus): CallerSite[] {
  return CALLER_SITES.filter((s) => s.targets !== "dynamic" && s.targets.includes(to)).sort(compareSites);
}

/** Call sites with a target that comes from input; any new edge may reach them. Sorted by file and line. */
export function dynamicCallers(): CallerSite[] {
  return CALLER_SITES.filter((s) => s.targets === "dynamic").sort(compareSites);
}
