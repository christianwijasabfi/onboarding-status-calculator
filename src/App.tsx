import { useEffect, useMemo, useState } from "react";
import { FlattenConverter } from "./FlattenConverter";
import { HowToUse } from "./HowToUse";
import { OutcomeLegend } from "./OutcomeLegend";
import {
  DEFAULT_LORA_SAMPLE_ID,
  LORA_SAMPLES,
  sampleById,
  sampleEventJson,
} from "./lora/samples";
import exampleBatch from "./samples/example-batch.json";
import exampleDecision from "./samples/example-decision.json";
import { batchRowMatches, parseBatchText, type BatchCase } from "./lib/batch";
import {
  deriveFromLoraEvent,
  deriveFromLoraEventText,
  eventTypeFromSubject,
  loraEventTextHasSubject,
} from "./lib/lora-event";
import {
  buildDecisionInput,
  DEFAULT_STATUS_FIELD,
  EMPTY_FIELDS,
  resolveOutcome,
  type BuiltDecisionInput,
  type ResolveResult,
} from "./lib/outcome";
import { OUTCOME_GUIDE } from "./lib/outcome-guide";
import {
  GORULES_DOWNLOADS,
  POC_CASE_COUNT,
  POC_RULE_VERSION,
  POC_SAMPLE_COUNT,
} from "./lib/public-url";
import { evaluateJdm, parseJdmJson, type JdmDocument } from "./lib/zen-engine";
import { createProductionStateMachine } from "./sm/application-form-sm";
import { APPLICATION_STATUSES, type ApplicationStatus } from "./sm/statuses";

const EVENT_SUGGESTIONS = [
  "STATUS_CHANGED",
  "ASSISTANCE_CHANNEL_CHANGED",
  "SUBMISSION_DATE_CHANGED",
  "TASK_CREATED",
  "TASK_ASSIGNED",
  "NEGO_REQUEST",
  "status_changed",
  "assistance_channel_changed",
  "submission_date_changed",
  "task.created",
  "task.assigned",
];

const LOAN_STATUS_SUGGESTIONS = [
  "new",
  "pre_qualified",
  "pre_approved",
  "approved",
  "rejected",
  "canceled",
  "live",
  "disbursed",
  "expired",
];

const sm = createProductionStateMachine();

type LoadedDecision = {
  name: string;
  jdm: JdmDocument;
  text: string;
};

export function App() {
  const [decision, setDecision] = useState<LoadedDecision | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [statusField, setStatusField] = useState(DEFAULT_STATUS_FIELD);
  const [inputMode, setInputMode] = useState<"event" | "simple">("event");
  const [sampleId, setSampleId] = useState(DEFAULT_LORA_SAMPLE_ID);
  const [eventText, setEventText] = useState(() =>
    sampleEventJson(sampleById(DEFAULT_LORA_SAMPLE_ID)),
  );
  const [eventType, setEventType] = useState("STATUS_CHANGED");
  const [loanStatus, setLoanStatus] = useState("pre_qualified");
  const [taskType, setTaskType] = useState("");
  const [assistanceChannel, setAssistanceChannel] = useState("");
  const [surveyLocationType, setSurveyLocationType] = useState("branch");
  const [extraText, setExtraText] = useState("{}");
  const [currentStatus, setCurrentStatus] = useState<ApplicationStatus>("USER_CONFIRMED");
  const [rawOutput, setRawOutput] = useState<unknown>(null);
  const [outcome, setOutcome] = useState<ResolveResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [batchText, setBatchText] = useState("");
  const [batchRows, setBatchRows] = useState<
    Array<{ row: BatchCase; pass: boolean; actual: ResolveResult | null; error?: string }>
  >([]);
  const [batchError, setBatchError] = useState<string | null>(null);

  const extraJson = useMemo(() => {
    try {
      return extraText.trim() ? (JSON.parse(extraText) as unknown) : {};
    } catch {
      return null;
    }
  }, [extraText]);

  const simpleInput = extraJson === null
    ? null
    : buildDecisionInput({
        eventType,
        loanStatus,
        taskType,
        assistanceChannel,
        surveyLocationType,
        extraJson,
      });

  const sampleFallbackEventType = eventTypeFromSubject(
    String(sampleById(sampleId).event.subject ?? ""),
  );

  const eventDerived = useMemo(() => {
    try {
      return {
        built: deriveFromLoraEventText(eventText, {
          fallbackEventType: sampleFallbackEventType,
        }),
        error: null as string | null,
      };
    } catch (error) {
      return {
        built: null as BuiltDecisionInput | null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [eventText, sampleFallbackEventType]);

  const decisionInput = inputMode === "event" ? eventDerived.built : simpleInput;

  function loadJdm(name: string, text: string) {
    try {
      const jdm = parseJdmJson(text);
      setDecision({ name, jdm, text });
      setDecisionError(null);
      setRawOutput(null);
      setOutcome(null);
    } catch (error) {
      setDecision(null);
      setDecisionError(error instanceof Error ? error.message : String(error));
    }
  }

  async function onUpload(file: File | undefined) {
    if (!file) return;
    loadJdm(file.name, await file.text());
  }

  async function evaluateLoaded(
    jdm: JdmDocument,
    built: BuiltDecisionInput,
    status: ApplicationStatus,
  ) {
    setRunning(true);
    setRunError(null);
    try {
      const raw = await evaluateJdm(jdm, built.input);
      setRawOutput(raw);
      setOutcome(
        resolveOutcome({
          currentStatus: status,
          rawOutput: raw,
          statusField,
          sm,
        }),
      );
    } catch (error) {
      setRawOutput(null);
      setRunError(error instanceof Error ? error.message : String(error));
      setOutcome({
        kind: "RULE_ENGINE_ERROR",
        currentStatus: status,
        suggestedStatus: null,
        allowedFromCurrent: sm.allowedTargets(status),
        fields: EMPTY_FIELDS,
      });
    } finally {
      setRunning(false);
    }
  }

  async function runOnce() {
    if (!decision || !decisionInput) return;
    await evaluateLoaded(decision.jdm, decisionInput, currentStatus);
  }

  function applySample(id: string, loaded?: LoadedDecision | null) {
    const sample = sampleById(id);
    const fallbackEventType = eventTypeFromSubject(String(sample.event.subject ?? ""));
    const keepPastedBody = eventText.trim() !== "" && !loraEventTextHasSubject(eventText);
    setSampleId(sample.id);
    setCurrentStatus(sample.currentStatus);
    setInputMode("event");
    if (!keepPastedBody) {
      setEventText(sampleEventJson(sample));
    }
    const active = loaded ?? decision;
    if (!active) return;
    try {
      const built = keepPastedBody
        ? deriveFromLoraEventText(eventText, { fallbackEventType })
        : deriveFromLoraEvent(sample.event);
      void evaluateLoaded(active.jdm, built, sample.currentStatus);
    } catch (error) {
      setRawOutput(null);
      setRunError(error instanceof Error ? error.message : String(error));
      setOutcome(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(GORULES_DOWNLOADS.decision);
        if (!res.ok) throw new Error(`Could not load bundled decision (${res.status})`);
        const text = await res.text();
        if (cancelled) return;
        const jdm = parseJdmJson(text);
        const loaded: LoadedDecision = {
          name: "Bundled PoC decision (2026-12-09)",
          jdm,
          text,
        };
        setPaste(text);
        setDecision(loaded);
        setDecisionError(null);
        const sample = sampleById(DEFAULT_LORA_SAMPLE_ID);
        const built = deriveFromLoraEvent(sample.event);
        const raw = await evaluateJdm(jdm, built.input);
        if (cancelled) return;
        setRawOutput(raw);
        setOutcome(
          resolveOutcome({
            currentStatus: sample.currentStatus,
            rawOutput: raw,
            statusField: DEFAULT_STATUS_FIELD,
            sm,
          }),
        );
      } catch (error) {
        if (!cancelled) {
          setDecisionError(error instanceof Error ? error.message : String(error));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function runBatch(source: string) {
    if (!decision) {
      setBatchError("Load a decision file first.");
      return;
    }
    setBatchError(null);
    try {
      const cases = parseBatchText(source);
      const results = [];
      for (const row of cases) {
        try {
          const built = buildDecisionInput({
            eventType: row.eventType,
            loanStatus: row.loanStatus,
            taskType: row.taskType,
            assistanceChannel: row.assistanceChannel,
            surveyLocationType: row.surveyLocationType,
            extraJson: row.extraJson,
          });
          const raw = await evaluateJdm(decision.jdm, built.input);
          const actual = resolveOutcome({
            currentStatus: row.currentStatus,
            rawOutput: raw,
            statusField,
            sm,
          });
          const pass = batchRowMatches(row, actual);
          results.push({ row, pass, actual });
        } catch (error) {
          const actual: ResolveResult = {
            kind: "RULE_ENGINE_ERROR",
            currentStatus: row.currentStatus,
            suggestedStatus: null,
            allowedFromCurrent: sm.allowedTargets(row.currentStatus),
            fields: EMPTY_FIELDS,
          };
          results.push({
            row,
            pass: batchRowMatches(row, actual),
            actual,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      setBatchRows(results);
    } catch (error) {
      setBatchRows([]);
      setBatchError(error instanceof Error ? error.message : String(error));
    }
  }

  const allowed = sm.allowedTargets(currentStatus);

  return (
    <main>
      <p className="page-nav">
        <a href="./edges.html">State machine edge impact calculator →</a>
      </p>
      <h1>Onboarding status calculator</h1>
      <p className="lede">
        Client-side test harness: a GoRules JDM suggests <code>target_status</code>, then
        ApplicationFormSM decides whether onboarding would save it. Nothing is persisted. Bundled
        files are PoC / example data, not published BFI production rules.
      </p>

      <HowToUse />

      <section className="card">
        <h2>Download GoRules files</h2>
        <p className="muted">
          rule_version {POC_RULE_VERSION}. {POC_CASE_COUNT} test cases. {POC_SAMPLE_COUNT} sample
          inputs.
        </p>
        <div className="row">
          <a className="button" href={GORULES_DOWNLOADS.zip} download>
            Download zip
          </a>
          <a href={GORULES_DOWNLOADS.decision} download>
            lora_status_mapping.json
          </a>
          <a href={GORULES_DOWNLOADS.samples} download>
            lora_status_mapping.samples.json
          </a>
          <a href={GORULES_DOWNLOADS.cases} download>
            lora_status_mapping.test-cases.csv
          </a>
        </div>
      </section>

      <section className="card">
        <h2>1. Decision file (JDM JSON)</h2>
        <p className="muted">
          Kept in browser memory only. Evaluated with official <code>@gorules/zen-engine@2.1.12</code>{" "}
          (WASM in the browser).
        </p>
        <div className="row">
          <button
            type="button"
            onClick={() => {
              void (async () => {
                try {
                  const res = await fetch(GORULES_DOWNLOADS.decision);
                  if (!res.ok) throw new Error(`Could not load bundled decision (${res.status})`);
                  const text = await res.text();
                  setPaste(text);
                  loadJdm("Bundled PoC decision (2026-12-09)", text);
                } catch (error) {
                  setDecisionError(error instanceof Error ? error.message : String(error));
                }
              })();
            }}
          >
            Load bundled PoC decision
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              const text = JSON.stringify(exampleDecision, null, 2);
              setPaste(text);
              loadJdm("Example decision table (not BFI rules)", text);
            }}
          >
            Load example decision table
          </button>
        </div>
        <div className="grid" style={{ marginTop: 12 }}>
          <div>
            <label htmlFor="jdm-file">Upload JDM JSON</label>
            <input
              id="jdm-file"
              type="file"
              accept="application/json,.json"
              onChange={(e) => void onUpload(e.target.files?.[0])}
            />
          </div>
          <div>
            <label htmlFor="status-field">Suggested-status output field</label>
            <input
              id="status-field"
              value={statusField}
              onChange={(e) => setStatusField(e.target.value || DEFAULT_STATUS_FIELD)}
            />
          </div>
        </div>
        <label htmlFor="jdm-paste" style={{ marginTop: 12 }}>
          Or paste JDM JSON
        </label>
        <textarea
          id="jdm-paste"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          spellCheck={false}
        />
        <div className="row">
          <button type="button" onClick={() => loadJdm("pasted.json", paste)}>
            Use pasted JSON
          </button>
        </div>
        {decisionError ? <div className="banner error">{decisionError}</div> : null}
        {decision ? (
          <p className="muted">
            Loaded: <strong>{decision.name}</strong> ({decision.jdm.nodes?.length ?? 0} nodes)
          </p>
        ) : (
          <p className="muted">No decision loaded yet.</p>
        )}
      </section>

      <section className="card">
        <h2>2. One LORA event</h2>
        <p className="muted">
          Paste the raw event as onboarding receives it: NATS <code>subject</code> plus body{" "}
          <code>timestamp</code>, <code>values</code>, <code>tenant_values</code> (status events
          may include <code>document_data</code>). Keys may use a <code>$.</code> prefix. A real
          LORA body has no <code>subject</code>. In that case <strong>Sample event</strong> sets{" "}
          <code>event_type</code>. The calculator derives the same flat decision input onboarding
          will use.
        </p>
        <div className="grid">
          <div>
            <label htmlFor="sample-event">Sample event</label>
            <select
              id="sample-event"
              value={sampleId}
              onChange={(e) => applySample(e.target.value)}
            >
              {LORA_SAMPLES.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  {sample.label}
                </option>
              ))}
            </select>
            <p className="muted">
              Sets <code>event_type</code> when the JSON has no <code>subject</code>.
            </p>
          </div>
          <div>
            <label htmlFor="current">Current onboarding status</label>
            <select
              id="current"
              value={currentStatus}
              onChange={(e) => setCurrentStatus(e.target.value as ApplicationStatus)}
            >
              {APPLICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="tabs" role="tablist" aria-label="Event input mode">
          <button
            type="button"
            role="tab"
            className={inputMode === "event" ? undefined : "secondary"}
            aria-selected={inputMode === "event"}
            onClick={() => setInputMode("event")}
          >
            LORA event JSON
          </button>
          <button
            type="button"
            role="tab"
            className={inputMode === "simple" ? undefined : "secondary"}
            aria-selected={inputMode === "simple"}
            onClick={() => setInputMode("simple")}
          >
            Simple fields
          </button>
          <button
            type="button"
            role="tab"
            className="secondary"
            aria-selected={false}
            onClick={() =>
              document.getElementById("flatten-converter")?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Flatten converter
          </button>
        </div>
        {inputMode === "event" ? (
          <>
            <label htmlFor="lora-event" style={{ marginTop: 12 }}>
              LORA event JSON
            </label>
            <textarea
              id="lora-event"
              className="event-json"
              value={eventText}
              onChange={(e) => setEventText(e.target.value)}
              spellCheck={false}
            />
            {eventDerived.error ? <div className="banner error">{eventDerived.error}</div> : null}
          </>
        ) : (
          <>
            <div className="grid" style={{ marginTop: 12 }}>
              <div>
                <label htmlFor="event-type">Event type</label>
                <input
                  id="event-type"
                  list="event-suggestions"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                />
                <datalist id="event-suggestions">
                  {EVENT_SUGGESTIONS.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="loan-status">LORA loan status</label>
                <input
                  id="loan-status"
                  list="loan-suggestions"
                  value={loanStatus}
                  onChange={(e) => setLoanStatus(e.target.value)}
                />
                <datalist id="loan-suggestions">
                  {LOAN_STATUS_SUGGESTIONS.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="task-type">task_type</label>
                <input id="task-type" value={taskType} onChange={(e) => setTaskType(e.target.value)} />
              </div>
              <div>
                <label htmlFor="channel">assistance_channel</label>
                <input
                  id="channel"
                  value={assistanceChannel}
                  onChange={(e) => setAssistanceChannel(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="survey-loc">survey_location_type</label>
                <input
                  id="survey-loc"
                  value={surveyLocationType}
                  onChange={(e) => setSurveyLocationType(e.target.value)}
                />
              </div>
            </div>
            <label htmlFor="extra" style={{ marginTop: 12 }}>
              Extra LORA payload JSON (flattened, then deny-list applied; current status is never sent)
            </label>
            <textarea id="extra" value={extraText} onChange={(e) => setExtraText(e.target.value)} />
            {extraJson === null ? (
              <div className="banner error">Extra JSON is not valid JSON.</div>
            ) : null}
          </>
        )}
        <h2 style={{ marginTop: 16 }}>Derived decision input (read-only)</h2>
        <pre>{JSON.stringify(decisionInput?.input ?? null, null, 2)}</pre>
        {decisionInput?.flattenDropped.length ? (
          <p className="banner warn">
            Dropped arrays/nulls:{" "}
            <code>
              {decisionInput.flattenDropped
                .map((item) => `${item.key} (${item.reason})`)
                .join(", ")}
            </code>
          </p>
        ) : null}
        {decisionInput?.collisions.length ? (
          <p className="banner warn">
            Collisions (winner listed):{" "}
            {decisionInput.collisions.map((item) => (
              <code key={item.key} style={{ display: "block" }}>
                {item.key}: {JSON.stringify(item.winner)} won over{" "}
                {item.losers.map((loser) => JSON.stringify(loser)).join(", ")}
              </code>
            ))}
          </p>
        ) : null}
        {decisionInput?.droppedKeys.length ? (
          <p className="banner warn">
            Dropped / denied (not sent to GoRules):{" "}
            <code>{decisionInput.droppedKeys.join(", ")}</code>
          </p>
        ) : (
          <p className="muted">No deny-list keys dropped.</p>
        )}
        <p className="muted">
          Allowed from <code>{currentStatus}</code>:{" "}
          {allowed.length ? allowed.join(", ") : "(none)"}
        </p>
        <div className="row">
          <button type="button" disabled={!decision || !decisionInput || running} onClick={() => void runOnce()}>
            {running ? "Running…" : "3. Run decision"}
          </button>
        </div>
        {runError ? <div className="banner error">{runError}</div> : null}
      </section>

      <FlattenConverter />

      {rawOutput !== null || outcome ? (
        <section className="card">
          <h2>Result</h2>
          {outcome ? (
            <>
              <div className={`outcome ${outcome.kind}`}>{outcome.kind}</div>
              <p className="outcome-explain">{OUTCOME_GUIDE[outcome.kind].summary}</p>
              <p className="muted">
                Log value: <code>application_form_lora_event_log.outcome</code> ={" "}
                <code>{OUTCOME_GUIDE[outcome.kind].logValue}</code>
              </p>
              <p>
                Suggested <code>{statusField}</code>:{" "}
                <strong>{outcome.suggestedStatus ?? "(none)"}</strong>
                {outcome.fromTo ? (
                  <>
                    {" "}
                    ({outcome.fromTo.from} → {outcome.fromTo.to})
                  </>
                ) : null}
              </p>
              <ul>
                <li>
                  rule_id: <code>{JSON.stringify(outcome.fields.ruleId)}</code>
                </li>
                <li>
                  reason: <code>{JSON.stringify(outcome.fields.reason)}</code>
                </li>
                <li>
                  rule_version: <code>{JSON.stringify(outcome.fields.ruleVersion)}</code>
                </li>
                <li>
                  skip_when_current_in:{" "}
                  <code>{JSON.stringify(outcome.fields.skipWhenCurrentIn)}</code>
                </li>
                {Object.entries(outcome.fields.extras).map(([key, value]) => (
                  <li key={key}>
                    {key}: <code>{JSON.stringify(value)}</code>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {rawOutput !== null ? (
            <>
              <h2>Raw engine output</h2>
              <pre>{JSON.stringify(rawOutput, null, 2)}</pre>
            </>
          ) : null}
          <OutcomeLegend />
        </section>
      ) : null}

      <section className="card">
        <h2>6. Batch mode</h2>
        <p className="muted">
          CSV or JSON with <code>event_type</code>, <code>loan_status</code>,{" "}
          <code>task_type</code>, <code>assistance_channel</code>,{" "}
          <code>survey_location_type</code>, <code>extra_json</code>,{" "}
          <code>current_status</code>, <code>expected_target_status</code> (empty = none),{" "}
          <code>expected_rule_id</code>, <code>expected_outcome</code>.
        </p>
        <div className="row">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              const text = JSON.stringify(exampleBatch, null, 2);
              setBatchText(text);
              void runBatch(text);
            }}
          >
            Run example batch
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              void (async () => {
                try {
                  const res = await fetch(GORULES_DOWNLOADS.cases);
                  if (!res.ok) throw new Error(`Could not load bundled CSV (${res.status})`);
                  const text = await res.text();
                  setBatchText(text);
                  await runBatch(text);
                } catch (error) {
                  setBatchError(error instanceof Error ? error.message : String(error));
                }
              })();
            }}
          >
            Run bundled PoC CSV
          </button>
        </div>
        <label htmlFor="batch-file" style={{ marginTop: 12 }}>
          Upload CSV/JSON
        </label>
        <input
          id="batch-file"
          type="file"
          accept=".json,.csv,text/csv,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const text = await file.text();
            setBatchText(text);
            await runBatch(text);
          }}
        />
        <label htmlFor="batch-paste" style={{ marginTop: 12 }}>
          Or paste cases
        </label>
        <textarea id="batch-paste" value={batchText} onChange={(e) => setBatchText(e.target.value)} />
        <div className="row">
          <button type="button" disabled={!decision} onClick={() => void runBatch(batchText)}>
            Run batch
          </button>
        </div>
        {batchError ? <div className="banner error">{batchError}</div> : null}
        {batchRows.length ? (
          <>
            <p>
              {batchRows.filter((r) => r.pass).length} / {batchRows.length} passed
            </p>
            <table>
              <thead>
                <tr>
                  <th>id</th>
                  <th>current</th>
                  <th>expected</th>
                  <th>actual</th>
                  <th>result</th>
                </tr>
              </thead>
              <tbody>
                {batchRows.map((item) => (
                  <tr key={item.row.id}>
                    <td>{item.row.id}</td>
                    <td>{item.row.currentStatus}</td>
                    <td>
                      {item.row.expectedOutcome ?? "—"}
                      {" / "}
                      {item.row.expectedStatus ?? "none"}
                      {item.row.expectedRuleId ? ` / ${item.row.expectedRuleId}` : ""}
                    </td>
                    <td>
                      {item.error
                        ? item.error
                        : `${item.actual?.kind ?? "—"} / ${item.actual?.suggestedStatus ?? "none"} / ${String(item.actual?.fields.ruleId ?? "")}`}
                    </td>
                    <td className={item.pass ? "pass" : "fail"}>{item.pass ? "PASS" : "FAIL"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </section>
    </main>
  );
}
