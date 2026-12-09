import type { ApplicationStatus } from "./statuses";
import { PRODUCTION_CHAINS, PRODUCTION_PAIRS } from "./transitions";

export class StateException extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StateException";
  }
}

export type ApplicationForm = {
  id?: string;
  status: ApplicationStatus;
};

/**
 * TypeScript port of ApplicationFormSM + the AbstractSM transition helpers
 * used by ApplicationFormSMTest.
 */
export class ApplicationFormSM {
  private edges = new Map<ApplicationStatus, Set<ApplicationStatus>>();
  private built = false;

  constructor() {
    for (const chain of PRODUCTION_CHAINS) {
      this.addTransitions(...chain);
    }
    for (const [from, to] of PRODUCTION_PAIRS) {
      this.addTransition(from, to);
    }
  }

  addTransition(from: ApplicationStatus, to: ApplicationStatus): void {
    let dest = this.edges.get(from);
    if (!dest) {
      dest = new Set();
      this.edges.set(from, dest);
    }
    dest.add(to);
  }

  /** Fully connect consecutive groups, matching AbstractSM.addTransitions(List...). */
  addTransitions(...groups: ApplicationStatus[][]): void {
    for (let i = 0; i < groups.length - 1; i++) {
      for (const from of groups[i]) {
        for (const to of groups[i + 1]) {
          this.addTransition(from, to);
        }
      }
    }
  }

  build(): void {
    this.built = true;
  }

  canTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
    return this.edges.get(from)?.has(to) ?? false;
  }

  allowedTargets(from: ApplicationStatus): ApplicationStatus[] {
    const dest = this.edges.get(from);
    if (!dest) return [];
    return [...dest].sort();
  }

  updateApplicationWithState(
    formOrId: ApplicationForm | string | undefined,
    formOrTarget?: ApplicationForm | ApplicationStatus,
    targetStatus?: ApplicationStatus,
  ): ApplicationForm {
    const { form, target } = this.resolveArgs(formOrId, formOrTarget, targetStatus);
    if (!this.built) {
      throw new StateException("State machine has not been built");
    }
    if (!this.canTransition(form.status, target)) {
      throw new StateException(`Transition not allowed: ${form.status} -> ${target}`);
    }
    form.status = target;
    return form;
  }

  updateApplicationStateIgnoreException(
    form: ApplicationForm,
    targetStatus: ApplicationStatus,
  ): ApplicationForm {
    try {
      return this.updateApplicationWithState(form, targetStatus);
    } catch (error) {
      if (error instanceof StateException) {
        return form;
      }
      throw error;
    }
  }

  private resolveArgs(
    formOrId: ApplicationForm | string | undefined,
    formOrTarget?: ApplicationForm | ApplicationStatus,
    targetStatus?: ApplicationStatus,
  ): { form: ApplicationForm; target: ApplicationStatus } {
    if (typeof formOrId === "object" && formOrId !== null && "status" in formOrId) {
      return { form: formOrId, target: formOrTarget as ApplicationStatus };
    }
    return { form: formOrTarget as ApplicationForm, target: targetStatus as ApplicationStatus };
  }
}

export function createProductionStateMachine(): ApplicationFormSM {
  const sm = new ApplicationFormSM();
  sm.build();
  return sm;
}
