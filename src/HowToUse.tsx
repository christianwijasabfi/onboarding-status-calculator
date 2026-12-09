import { useState } from "react";
import { GORULES_DOWNLOADS, POC_CASE_COUNT, POC_RULE_VERSION } from "./lib/public-url";

const STORAGE_KEY = "osc-how-to-use-open";

function initialOpen(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return true;
    return stored === "1";
  } catch {
    return true;
  }
}

export function HowToUse() {
  const [open, setOpen] = useState(initialOpen);

  function toggle() {
    setOpen((current) => {
      const next = !current;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  return (
    <section className="card help" id="how-to-use">
      <div className="help-head">
        <h2>How to use</h2>
        <button type="button" className="secondary" onClick={toggle}>
          {open ? "Hide guide" : "Show guide"}
        </button>
      </div>
      {open ? (
        <div className="help-body">
          <h3>What this calculator does</h3>
          <p>
            A LORA event is turned into a flat list of inputs. GoRules suggests a{" "}
            <code>target_status</code>. The onboarding ApplicationFormSM state machine then
            decides if that status can be saved.
          </p>
          <p>
            This page does not write to a database. It only shows what onboarding would do.
          </p>

          <h3>Outcomes</h3>
          <ul>
            <li>
              <strong>APPLIED</strong> — the move is allowed. Onboarding would save the new
              status.
            </li>
            <li>
              <strong>NO_CHANGE</strong> — the suggestion is the same as the current status.
              Nothing is saved.
            </li>
            <li>
              <strong>SKIPPED_BY_GUARD</strong> — the rule returned{" "}
              <code>skip_when_current_in</code> and the current status is in that list. The
              suggestion is ignored before the state machine.
            </li>
            <li>
              <strong>BLOCKED_BY_STATE_MACHINE</strong> — GoRules suggested a status, but
              ApplicationFormSM does not allow that move. Onboarding would send this to
              quarantine.
            </li>
            <li>
              <strong>NO_SUGGESTION</strong> — the decision returned no{" "}
              <code>target_status</code> (absent or null). Status is not changed.
            </li>
            <li>
              <strong>RULE_ENGINE_ERROR</strong> — the JDM file failed to run. Onboarding would
              send this to quarantine.
            </li>
          </ul>

          <h3>Try one event</h3>
          <ol>
            <li>
              Click <strong>Load bundled PoC decision</strong>, or upload a JDM JSON file from
              the GoRules editor.
            </li>
            <li>
              Fill <code>event_type</code>, <code>loan_status</code>, <code>task_type</code>,{" "}
              <code>assistance_channel</code>, and <code>survey_location_type</code> as needed.
            </li>
            <li>
              Add extra scalar payload keys in the extra JSON box. Nested keys are flattened to
              the full path joined with <code>_</code>. Arrays are dropped.
            </li>
            <li>
              Before evaluation, keys matching the onboarding deny-list are dropped. Default
              patterns: <code>name</code>, <code>phone</code>, <code>mobile</code>,{" "}
              <code>nik</code>, <code>email</code>, <code>address</code>. A key is dropped if,
              after stripping a leading <code>$.</code> and lowercasing, a pattern is one of
              its <code>_</code> tokens or the key ends with that pattern. Core keys (
              <code>event_type</code>, <code>loan_status</code>, <code>task_type</code>,{" "}
              <code>assistance_channel</code>, <code>survey_location_type</code>) are never
              dropped. Dropped keys are listed in the result.
            </li>
            <li>Pick the current onboarding status. It is not sent to GoRules.</li>
            <li>
              Click <strong>Run decision</strong>. Read the outcome,{" "}
              <code>target_status</code>, and <code>rule_id</code>.
            </li>
          </ol>

          <h3>Run the bundled test cases</h3>
          <p>
            Load the PoC decision first. Then click <strong>Run bundled PoC CSV</strong> (
            {POC_CASE_COUNT} cases, rule_version {POC_RULE_VERSION}). You can also upload your
            own CSV.
          </p>
          <p>
            To change a rule: edit the table in GoRules, export JDM JSON, load it here, and run
            the same cases again.
          </p>

          <h3>Download the files</h3>
          <p>
            Use <strong>Download GoRules files</strong> below. You can take the zip or each file
            on its own. The zip is also on the GitHub release{" "}
            <code>build-2026-12-09</code>.
          </p>
          <p>
            Direct links:{" "}
            <a href={GORULES_DOWNLOADS.zip}>zip</a>
            {", "}
            <a href={GORULES_DOWNLOADS.decision}>decision JSON</a>
            {", "}
            <a href={GORULES_DOWNLOADS.samples}>sample inputs</a>
            {", "}
            <a href={GORULES_DOWNLOADS.cases}>test-cases CSV</a>.
          </p>

          <h3>Limits</h3>
          <p>
            The state machine copy is from bravo-onboarding-service master commit{" "}
            <code>1ab891e7b</code>. A new status or a new allowed edge needs an onboarding
            change. This app will not invent those transitions.
          </p>
        </div>
      ) : null}
    </section>
  );
}
