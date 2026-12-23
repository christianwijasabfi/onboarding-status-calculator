import type { ApplicationStatus } from "../sm/statuses";

/**
 * Work that the code already does when a form enters a status. Every row cites
 * the file and line at the commit in ./source.ts. A side effect belongs to a
 * code path, not to the status alone: it runs only when the move goes through
 * that path. Statuses without rows may still have effects in other places that
 * this list does not cover.
 */
export type SideEffect = {
  status: ApplicationStatus;
  path: string;
  file: string;
  line: number;
  effect: string;
};

const LORA = "nats/lora/LoraApplicationFormStatusService.java";
const LORA_PATH = "LORA status event (applyDecision, applyDocumentStatus, transitionToCancelAndPublish)";

export const SIDE_EFFECTS: SideEffect[] = [
  { status: "APPROVED", path: LORA_PATH, file: LORA, line: 32, effect: "Publishes the onboarding general event (loanManager.publishOnboardingGeneralEvent, line 311) when the form has an application group." },
  { status: "REJECTED", path: LORA_PATH, file: LORA, line: 32, effect: "Publishes the onboarding general event (line 311) when the form has an application group." },
  { status: "CANCEL", path: LORA_PATH, file: LORA, line: 32, effect: "Publishes the onboarding general event (line 311) when the form has an application group." },
  { status: "CANCEL", path: LORA_PATH, file: LORA, line: 39, effect: "Closes an active No Deal request as CLOSED_CANCELLED (closeActiveNegotiation, line 293), after taking the group lock (line 279)." },
  { status: "REJECTED", path: LORA_PATH, file: LORA, line: 39, effect: "Closes an active No Deal request as CLOSED_REJECTED (line 293), after taking the group lock (line 279)." },
  { status: "LEAD_EXPIRED", path: LORA_PATH, file: LORA, line: 39, effect: "Closes an active No Deal request as CLOSED_EXPIRED (line 293), after taking the group lock (line 279)." },
  { status: "CANCEL", path: LORA_PATH, file: LORA, line: 249, effect: "Runs CancelPostSubmission.move when the form has a user, so the CancelPostSubmissionStatusImpl effects below also apply." },
  { status: "CANCEL", path: "StatusApplication.move (CancelStatusImpl)", file: "services/applications/CancelStatusImpl.java", line: 66, effect: "Sets the vehicle license status." },
  { status: "CANCEL", path: "StatusApplication.move (CancelStatusImpl)", file: "services/applications/CancelStatusImpl.java", line: 95, effect: "Sends the assignment status (assignmentStatusPublisher.storeAndSend) when every other lead in the group is in an end state." },
  { status: "CANCEL", path: "StatusApplication.move (CancelPostSubmissionStatusImpl)", file: "services/applications/CancelPostSubmissionStatusImpl.java", line: 53, effect: "Sets the vehicle license status." },
  { status: "CANCEL", path: "StatusApplication.move (CancelPostSubmissionStatusImpl)", file: "services/applications/CancelPostSubmissionStatusImpl.java", line: 55, effect: "Updates the cancel request data on the application group." },
  { status: "CANCEL", path: "StatusApplication.move (CancelPostSubmissionStatusImpl)", file: "services/applications/CancelPostSubmissionStatusImpl.java", line: 69, effect: "Sends the assignment status when every other lead in the group is in an end state." },
  { status: "CANCEL", path: "MultiAssetLoanManagerImpl.handleUpdateStatus", file: "services/impl/MultiAssetLoanManagerImpl.java", line: 1620, effect: "Sets the vehicle license status." },
  { status: "REJECTED", path: "StatusApplication.move (RejectedStatusImpl)", file: "services/applications/RejectedStatusImpl.java", line: 44, effect: "Sets the vehicle license status." },
  { status: "REJECTED", path: "StatusApplication.move (RejectedStatusImpl)", file: "services/applications/RejectedStatusImpl.java", line: 58, effect: "Sends the assignment status when every other lead in the group is in an end state." },
  { status: "LEAD_EXPIRED", path: "StatusApplication.move (LeadExpiredStatusImpl)", file: "services/applications/LeadExpiredStatusImpl.java", line: 42, effect: "Sets the vehicle license status." },
  { status: "LEAD_EXPIRED", path: "StatusApplication.move (LeadExpiredStatusImpl)", file: "services/applications/LeadExpiredStatusImpl.java", line: 56, effect: "Sends the assignment status when every other lead in the group is in an end state." },
  { status: "DISBURSED", path: "StatusApplication.move (DisbursedStatusImpl)", file: "services/applications/DisbursedStatusImpl.java", line: 38, effect: "Sets the vehicle license status." },
  { status: "DISBURSED", path: "StatusApplication.move (DisbursedStatusImpl)", file: "services/applications/DisbursedStatusImpl.java", line: 43, effect: "Sends the assignment status for the group." },
  { status: "GO_LIVE", path: "StatusApplication.move (GoLiveStatusImpl)", file: "services/applications/GoLiveStatusImpl.java", line: 49, effect: "Sets the vehicle license status." },
  { status: "GO_LIVE", path: "StatusApplication.move (GoLiveStatusImpl)", file: "services/applications/GoLiveStatusImpl.java", line: 73, effect: "Extends the agent expiration date (GOLIVE extension) when a marketing ID is set." },
  { status: "DONE_GO_LIVE", path: "StatusApplication.move (DoneGoLiveStatusImpl)", file: "services/applications/DoneGoLiveStatusImpl.java", line: 33, effect: "Sets the vehicle license status." },
  { status: "SUBMITTED_SALESTRAX", path: "StatusApplication.move (SubmittedSalestraxStatusImpl)", file: "services/applications/SubmittedSalestraxStatusImpl.java", line: 33, effect: "Sets the vehicle license status." },
  { status: "VERIFIED", path: "StatusApplication.move (VerifiedStatusImpl)", file: "services/applications/VerifiedStatusImpl.java", line: 52, effect: "Sets the verified date time." },
  { status: "VERIFIED", path: "StatusApplication.move (VerifiedStatusImpl)", file: "services/applications/VerifiedStatusImpl.java", line: 62, effect: "Assigns an assistance assignment when isShouldAssignAssignment is true." },
  { status: "VERIFIED", path: "StatusApplication.move (VerifiedStatusImpl)", file: "services/applications/VerifiedStatusImpl.java", line: 67, effect: "Saves a collaboration form history row (VERIFIED)." },
  { status: "VERIFIED", path: "MultiAssetLoanManagerImpl.handleUpdateStatus", file: "services/impl/MultiAssetLoanManagerImpl.java", line: 1606, effect: "Sets the verified date time and saves a collaboration form history row (line 1610)." },
  { status: "COMPLETED_INFO", path: "StatusApplication.move (CompleteInfoStatusImpl)", file: "services/applications/CompleteInfoStatusImpl.java", line: 105, effect: "Saves a collaboration form history row (COMPLETED_INFO)." },
  { status: "VEHICLE_INFO_PROVIDED", path: "StatusApplication.move (VehicleInfoProvidedStatusImpl)", file: "services/applications/VehicleInfoProvidedStatusImpl.java", line: 47, effect: "Saves a collaboration form history row (VEHICLE_INFO_PROVIDED)." },
];

export function sideEffectsFor(status: ApplicationStatus): SideEffect[] {
  return SIDE_EFFECTS.filter((s) => s.status === status);
}
