/**
 * Production transitions for ApplicationFormSM.
 *
 * Source file: bravo-onboarding-service
 *   src/main/java/id/co/bfi/bravo/services/impl/ApplicationFormSM.java
 * Commit: 1ab891e7b
 * Re-checked on Dec 16, 2026 against master e18d8de02 (release 4.65.13):
 * the same 107 unique edges.
 *
 * Refresh: copy the constructor body from ApplicationFormSM.java. Each
 * addTransitions(List, List, ...) call becomes one inner array-of-arrays in
 * PRODUCTION_CHAINS (consecutive lists are fully connected). Each
 * addTransition(from, to) call becomes one pair in PRODUCTION_PAIRS.
 * Do not include ApplicationFormSMSharia.
 *
 * Enum source: ApplicationForm.ApplicationStatus in ApplicationForm.java
 * at the same commit.
 */
import type { ApplicationStatus } from "./statuses";

/** Sequential addTransitions(...) groups from the ApplicationFormSM constructor. */
export const PRODUCTION_CHAINS: ApplicationStatus[][][] = [
  // NDF 4W-style compose path (first addTransitions in the constructor)
  [
    ["CREATED"],
    ["LEAD_RESERVED", "PENDING", "LEAD_PENDING", "VERIFIED"],
    ["ADDRESS_PROVIDED"],
    ["BASIC_INFO_PROVIDED"],
    ["COMPLETED_INFO"],
    ["USER_CONFIRMED", "WAIT_VERIFICATION"],
    ["SURVEY", "REJECTED", "SUBMITTED_SALESTRAX"],
  ],
  // NDF2W
  [
    ["CREATED"],
    ["LEAD_RESERVED", "PENDING", "LEAD_PENDING", "VERIFIED"],
    ["VEHICLE_INFO_PROVIDED"],
    ["BASIC_INFO_PROVIDED"],
    ["COMPLETED_INFO"],
    ["USER_CONFIRMED"],
    ["SURVEY", "REJECTED", "SUBMITTED_SALESTRAX"],
  ],
];

/** Individual addTransition(from, to) calls from the constructor, in source order. */
export const PRODUCTION_PAIRS: Array<[ApplicationStatus, ApplicationStatus]> = [
  ["PENDING", "VERIFIED"],
  ["LEAD_PENDING", "VERIFIED"],
  ["LEAD_RESERVED", "LEAD_PENDING"],
  ["LEAD_RESERVED", "SUBMITTED_SALESTRAX"],
  ["LEAD_RESERVED", "USER_CONFIRMED"],
  ["WAIT_VERIFICATION", "USER_CONFIRMED"],
  ["CREATED", "CANCEL"],
  ["PENDING", "CANCEL"],
  ["LEAD_PENDING", "CANCEL"],
  ["VERIFIED", "CANCEL"],
  ["ADDRESS_PROVIDED", "CANCEL"],
  ["BASIC_INFO_PROVIDED", "CANCEL"],
  ["COMPLETED_INFO", "CANCEL"],
  ["ADDRESS_PROVIDED", "USER_CONFIRMED"],
  ["ADDRESS_PROVIDED", "WAIT_VERIFICATION"],
  ["BASIC_INFO_PROVIDED", "USER_CONFIRMED"],
  ["BASIC_INFO_PROVIDED", "WAIT_VERIFICATION"],
  ["VEHICLE_INFO_PROVIDED", "USER_CONFIRMED"],
  ["VEHICLE_INFO_PROVIDED", "WAIT_VERIFICATION"],
  ["VEHICLE_INFO_PROVIDED", "CANCEL"],
  ["SURVEY", "CANCEL"],
  ["SURVEY", "RESCORING"],
  ["APPROVAL_IN_PROGRESS", "RESCORING"],
  ["APPROVED", "RESCORING"],
  ["READY_FOR_GO_LIVE", "RESCORING"],
  ["RESCORING", "LEAD_PENDING"],
  ["RESCORING", "VERIFIED"],
  ["RESCORING", "LEAD_EXPIRED"],
  ["SUBMITTED_SALESTRAX", "CANCEL"],
  ["USER_CONFIRMED", "CANCEL"],
  ["LEAD_RESERVED", "CANCEL"],
  ["APPROVED", "CANCEL"],
  ["APPROVAL_IN_PROGRESS", "CANCEL"],
  ["READY_FOR_GO_LIVE", "CANCEL"],
  ["GO_LIVE", "CANCEL"],
  ["DONE_GO_LIVE", "CANCEL"],
  ["CREATED", "LEAD_EXPIRED"],
  ["LEAD_RESERVED", "LEAD_EXPIRED"],
  ["LEAD_PENDING", "LEAD_EXPIRED"],
  ["VERIFIED", "LEAD_EXPIRED"],
  ["VERIFIED", "LEAD_RESERVED"],
  ["ADDRESS_PROVIDED", "LEAD_EXPIRED"],
  ["VEHICLE_INFO_PROVIDED", "LEAD_EXPIRED"],
  ["BASIC_INFO_PROVIDED", "LEAD_EXPIRED"],
  ["COMPLETED_INFO", "LEAD_EXPIRED"],
  ["WAIT_VERIFICATION", "LEAD_EXPIRED"],
  ["WAIT_VERIFICATION", "CANCEL"],
  ["USER_CONFIRMED", "LEAD_EXPIRED"],
  ["SURVEY", "LEAD_EXPIRED"],
  ["APPROVAL_IN_PROGRESS", "LEAD_EXPIRED"],
  ["APPROVED", "LEAD_EXPIRED"],
  ["READY_FOR_GO_LIVE", "LEAD_EXPIRED"],
  ["VEHICLE_INFO_PROVIDED", "REJECTED_BLACKLIST_AREA"],
  ["BASIC_INFO_PROVIDED", "REJECTED_BLACKLIST_AREA"],
  ["COMPLETED_INFO", "REJECTED_BLACKLIST_AREA"],
  ["SURVEY", "APPROVED"],
  ["SURVEY", "REJECTED"],
  ["APPROVED", "REJECTED"],
  ["SURVEY", "APPROVAL_IN_PROGRESS"],
  ["SURVEY", "SUBMITTED_SALESTRAX"],
  ["APPROVAL_IN_PROGRESS", "APPROVED"],
  ["APPROVAL_IN_PROGRESS", "REJECTED"],
  ["APPROVED", "DISBURSED"],
  ["APPROVED", "GO_LIVE_IN_PROGRESS"],
  ["APPROVED", "READY_FOR_GO_LIVE"],
  ["READY_FOR_GO_LIVE", "REJECTED"],
  ["READY_FOR_GO_LIVE", "GO_LIVE"],
  ["READY_FOR_GO_LIVE", "DONE_GO_LIVE"],
  ["GO_LIVE_IN_PROGRESS", "GO_LIVE"],
  ["GO_LIVE", "REJECTED"],
  ["GO_LIVE", "DISBURSED"],
  ["GO_LIVE", "DONE_GO_LIVE"],
  ["DONE_GO_LIVE", "REJECTED"],
  ["DONE_GO_LIVE", "DISBURSED"],
  ["USER_CONFIRMED", "SUBMITTED_SALESTRAX"],
  ["VERIFIED", "COMPLETED_INFO"],
  ["LEAD_PENDING", "COMPLETED_INFO"],
  ["VERIFIED", "USER_CONFIRMED"],
  ["LEAD_PENDING", "USER_CONFIRMED"],
  ["USER_CONFIRMED", "READY_FOR_GO_LIVE"],
  ["USER_CONFIRMED", "REJECTED"],
  ["SUBMITTED_SALESTRAX", "SURVEY"],
  ["LEAD_RESERVED", "VERIFIED"],
  ["VERIFIED", "LEAD_PENDING"],
  ["LEAD_PENDING", "ADDRESS_PROVIDED"],
  ["LEAD_PROCESSING", "WAIT_VERIFICATION"],
  ["LEAD_PROCESSING", "USER_CONFIRMED"],
];
