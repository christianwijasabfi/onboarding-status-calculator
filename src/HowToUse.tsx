import { useState } from "react";
import { OutcomeLegend } from "./OutcomeLegend";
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

          <OutcomeLegend />

          <h3>LORA event JSON</h3>
          <p>
            On first load the calculator opens a sample status-change event (pre_qualified,
            survey at a branch, nested customer with a fake mobile number) and a default current
            status of <code>USER_CONFIRMED</code>. It loads the bundled PoC decision and runs
            automatically so you can see the JSON shape and the outcome.
          </p>
          <p>
            Paste the event as onboarding receives it: a NATS <code>subject</code> plus the body{" "}
            <code>{`{ "timestamp": ..., "values": {...}, "tenant_values": {...} }`}</code>.
            Any event type may carry <code>document_data</code>. Keys may use a{" "}
            <code>$.</code> prefix. You can wrap the body in <code>body</code> if that is how
            you captured it. A real LORA body has no <code>subject</code>. Then{" "}
            <strong>Sample event</strong> supplies <code>event_type</code> (for example Assistance
            channel changed → <code>ASSISTANCE_CHANNEL_CHANGED</code>). A <code>subject</code> in
            the JSON still wins.
          </p>
          <p>
            The app derives the decision input the same way onboarding will:{" "}
            <code>event_type</code> from the subject; core keys (
            <code>loan_status</code> from <code>document_status</code>, <code>task_type</code>,{" "}
            <code>assistance_channel</code>, <code>survey_location_type</code>); flatten nested
            objects with the full path joined by <code>_</code>; drop arrays and nulls;{" "}
            <code>document_data</code> is read on every event type; a real top-level key wins
            over a nested path with the same flat name; <code>values</code> wins over{" "}
            <code>tenant_values</code>; both win over <code>document_data</code>; core keys win
            over everything; then the deny-list. The derived flat input, dropped arrays/nulls,
            collisions, and denied keys are shown next to the result. Current onboarding status
            is never sent to GoRules.
          </p>
          <p>
            Use <strong>Sample event</strong> to load one example per event type covered by the
            rules. Selecting a sample fills the editor and re-runs, unless the editor already has
            a body with no <code>subject</code>. Then the sample only sets <code>event_type</code>.
            Use the <strong>Simple fields</strong> tab if you only want to type the five core keys.
          </p>
          <p>
            Deny-list patterns: <code>name</code>, <code>phone</code>, <code>mobile</code>,{" "}
            <code>nik</code>, <code>email</code>, <code>address</code>, <code>others</code>,{" "}
            <code>catatan</code>, <code>reason</code>. A key is dropped if, after stripping a
            leading <code>$.</code> and lowercasing, a pattern is one of its <code>_</code>{" "}
            tokens or the key ends with that pattern. Empty or repeated tokens do not throw.
            Core keys are never dropped.
          </p>

          <h3>Flatten converter</h3>
          <p>
            Use <strong>Flatten converter</strong> to paste any JSON object and see the flat key
            map (pretty JSON) with a Copy button. It uses the same flatten code as event
            derivation. Arrays and nulls are listed as dropped; collisions show which value won.{" "}
            <strong>Apply deny-list</strong> is on by default and lists denied keys separately.
            A nested sample is prefilled and converted on load.
          </p>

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
