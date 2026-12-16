import { useMemo, useState } from "react";
import { dynamicCallers, type CallerSite } from "./edges/callers";
import { edgeKey, shariaEdges, sortStatuses, type Edge } from "./edges/graph";
import {
  analyzeEdge,
  baselineAsJson,
  compareFullList,
  getBaseline,
  parseEdgeList,
  type EdgeImpact,
  type ListComparison,
} from "./edges/impact";
import type { SideEffect } from "./edges/side-effects";
import { ONBOARDING_COMMIT_SHORT, ONBOARDING_RELEASE, sourceUrl } from "./edges/source";
import { APPLICATION_STATUSES, type ApplicationStatus } from "./sm/statuses";

const BASELINE = getBaseline();
const SHARIA = shariaEdges();
const BASELINE_KEYS = new Set(BASELINE.map(edgeKey));
const DYNAMIC = dynamicCallers();

function groupByFrom(edges: Edge[]): Array<[ApplicationStatus, ApplicationStatus[]]> {
  const m = new Map<ApplicationStatus, ApplicationStatus[]>();
  for (const e of edges) {
    const list = m.get(e.from) ?? [];
    list.push(e.to);
    m.set(e.from, list);
  }
  return sortStatuses(m.keys()).map((k) => [k, sortStatuses(m.get(k)!)]);
}

function verdict(r: EdgeImpact): { label: string; cls: string } {
  if (r.exists) return { label: "Already exists", cls: "pass" };
  if (r.selfLoop) return { label: "New, self loop", cls: "fail" };
  if (r.backward) return { label: "New, backward", cls: "fail" };
  if (r.backwardWithOtherProposals) return { label: "New, backward with other proposals", cls: "warn-text" };
  return { label: "New, forward", cls: "warn-text" };
}

function SourceLink({ file, line }: { file: string; line: number }) {
  return (
    <a href={sourceUrl(file, line)} target="_blank" rel="noreferrer">
      <code>
        {file}:{line}
      </code>
    </a>
  );
}

function CallerTable({ rows }: { rows: CallerSite[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>File and line</th>
          <th>Method</th>
          <th>Call</th>
          <th>Target</th>
          <th>Note</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <tr key={`${s.file}:${s.line}`}>
            <td>
              <SourceLink file={s.file} line={s.line} />
            </td>
            <td>
              <code>{s.method}</code>
            </td>
            <td>
              <code>{s.call}</code>
            </td>
            <td>{s.targets === "dynamic" ? "From input" : s.targets.join(", ")}</td>
            <td>{s.note}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SideEffectTable({ rows }: { rows: SideEffect[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Code path</th>
          <th>What it does</th>
          <th>File and line</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <tr key={`${s.file}:${s.line}:${s.effect}`}>
            <td>{s.path}</td>
            <td>{s.effect}</td>
            <td>
              <SourceLink file={s.file} line={s.line} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StatusList({ items, empty }: { items: ApplicationStatus[]; empty: string }) {
  if (items.length === 0) return <span className="muted">{empty}</span>;
  return (
    <span>
      {items.map((s, i) => (
        <span key={s}>
          {i > 0 ? ", " : ""}
          <code>{s}</code>
        </span>
      ))}
    </span>
  );
}

function ImpactCard({ r, onRemove }: { r: EdgeImpact; onRemove: () => void }) {
  const v = verdict(r);
  const { from, to } = r.edge;
  return (
    <section className="card edge-card">
      <div className="help-head">
        <h3>
          <code>{from}</code> → <code>{to}</code> <span className={`badge ${v.cls}`}>{v.label}</span>
        </h3>
        <button type="button" className="secondary" onClick={onRemove}>
          Remove
        </button>
      </div>

      {r.exists ? (
        <p>
          This edge is already in ApplicationFormSM. Adding it again changes nothing. The callers and side effects below
          already apply today.
        </p>
      ) : (
        <>
          <p>
            <strong>Direction.</strong>{" "}
            {r.selfLoop
              ? "The edge points from a status to itself. Most callers skip a move to the same status, so this edge is likely a mistake."
              : r.backward
                ? "Backward. The target can already reach the from status, so this edge points against an existing path and makes a loop:"
                : r.backwardWithOtherProposals
                  ? "Forward against the current graph, but backward when the other proposed edges are added too. Together they make a loop."
                  : "Forward. The target cannot reach the from status today, so this edge does not make a loop."}
          </p>
          {r.backwardPath && !r.selfLoop && (
            <p className="path">
              Existing path: {r.backwardPath.map((s) => s).join(" → ")}. New edge: {from} → {to}.
            </p>
          )}
          <p>
            <strong>Newly reachable from {from}:</strong>{" "}
            <StatusList items={r.newlyReachable} empty="None. Every status after the target is already reachable." />
          </p>
          <p>
            <strong>Statuses whose reach grows:</strong>{" "}
            <StatusList items={r.upstreamAffected} empty="None." />
          </p>
        </>
      )}

      <h4>Flows that ask for a move to {to}</h4>
      <p className="muted">
        A form in {from} {r.exists ? "can already make" : "would start passing"} these checks for {to}
        {r.exists ? "." : " once this edge is in the shared graph."} Each call goes through{" "}
        <code>allowTransition</code>, directly or through <code>updateApplicationWithState</code> (
        <SourceLink file="services/impl/AbstractSM.java" line={42} />
        ).
      </p>
      {r.fixedCallers.length ? (
        <CallerTable rows={r.fixedCallers} />
      ) : (
        <p className="muted">No call site asks for {to} with a fixed target.</p>
      )}
      <details>
        <summary>
          {r.dynamicCallers.length} call sites take the target from input, so they may also ask for {to}
        </summary>
        <CallerTable rows={r.dynamicCallers} />
      </details>

      <h4>Side effects when a form enters {to}</h4>
      {r.sideEffects.length ? (
        <SideEffectTable rows={r.sideEffects} />
      ) : (
        <p className="muted">This page has no cited side effect for {to}. That does not prove there is none.</p>
      )}

      <h4>Sharia</h4>
      <p>
        {r.inSharia ? "The same move exists" : "The same move does not exist"} in ShariaApplicationFormSM. Sharia uses its
        own graph and its own <code>isBetween</code> / <code>isGreater</code> checks, so a change to ApplicationFormSM does
        not change Sharia.
      </p>
    </section>
  );
}

export function EdgesApp() {
  const [proposed, setProposed] = useState<Edge[]>([]);
  const [from, setFrom] = useState<ApplicationStatus>("SURVEY");
  const [to, setTo] = useState<ApplicationStatus>("CANCEL");
  const [listText, setListText] = useState("");
  const [listMode, setListMode] = useState<"extra" | "full">("extra");
  const [listErrors, setListErrors] = useState<string[]>([]);
  const [comparison, setComparison] = useState<ListComparison | null>(null);

  const impacts = useMemo(() => proposed.map((e) => analyzeEdge(e, proposed)), [proposed]);
  const newCount = impacts.filter((r) => !r.exists).length;
  const backwardCount = impacts.filter((r) => !r.exists && (r.backward || r.backwardWithOtherProposals)).length;

  function addEdges(edges: Edge[]) {
    setProposed((prev) => {
      const keys = new Set(prev.map(edgeKey));
      return [...prev, ...edges.filter((e) => !keys.has(edgeKey(e)))];
    });
  }

  function removeEdge(edge: Edge) {
    setProposed((prev) => prev.filter((e) => edgeKey(e) !== edgeKey(edge)));
  }

  function loadList(text: string) {
    const parsed = parseEdgeList(text);
    setListErrors(parsed.errors);
    if (listMode === "full") {
      const c = compareFullList(parsed.edges);
      setComparison(c);
      addEdges(c.extra);
    } else {
      setComparison(null);
      addEdges(parsed.edges);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setListText(text);
    loadList(text);
  }

  function downloadBaseline() {
    const blob = new Blob([baselineAsJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `application-form-sm-edges-${ONBOARDING_COMMIT_SHORT}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const pairExists = BASELINE_KEYS.has(edgeKey({ from, to }));

  return (
    <main className="edges-page">
      <p className="page-nav">
        <a href="./index.html">← Onboarding status calculator</a>
      </p>
      <h1>State machine edge impact calculator</h1>
      <p className="lede">
        Add extra moves (edges) to the onboarding ApplicationFormSM graph and see what changes. The baseline is the
        current graph from bravo-onboarding-service commit <code>{ONBOARDING_COMMIT_SHORT}</code> (release{" "}
        {ONBOARDING_RELEASE}). Everything runs in your browser. Nothing is saved.
      </p>

      <section className="card">
        <h2>How to read the result</h2>
        <ul>
          <li>
            <strong>Already exists</strong>: the move is in the current graph. No new impact.
          </li>
          <li>
            <strong>Backward</strong>: in the current graph, the target status can already reach the from status by
            following existing moves. The new edge points against that path and makes a loop (a cycle). A self loop (same
            from and to) also counts as backward. The current graph already has some loops, for example{" "}
            <code>VERIFIED → LEAD_RESERVED → VERIFIED</code>.
          </li>
          <li>
            <strong>Forward</strong>: the target cannot reach the from status, so the edge makes no loop.
          </li>
          <li>
            <strong>Newly reachable</strong>: statuses that the from status could not reach before, along any chain of
            moves.
          </li>
          <li>
            <strong>Flows</strong>: onboarding code that checks <code>allowTransition</code> for this target, directly or
            through <code>updateApplicationWithState</code>. With the new edge, a form in the from status passes these
            checks. Calls with a fixed target are listed first. Calls that take the target from input are listed under a
            fold.
          </li>
          <li>
            <strong>Side effects</strong>: work the code already does when a form enters the target status, with file and
            line. A side effect belongs to a code path, so it runs only when the move goes through that path.
          </li>
        </ul>
        <p className="muted">
          Only the conventional ApplicationFormSM is changed here. ShariaApplicationFormSM is a separate graph and stays
          the same unless its own edges change. The conventional SM has no <code>isBetween</code> or{" "}
          <code>isGreater</code> callers today; only Sharia uses them, so a new conventional edge does not change those
          checks.
        </p>
      </section>

      <section className="card">
        <h2>Proposed extra edges</h2>
        <div className="row">
          <label>
            From
            <select value={from} onChange={(e) => setFrom(e.target.value as ApplicationStatus)}>
              {APPLICATION_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            To
            <select value={to} onChange={(e) => setTo(e.target.value as ApplicationStatus)}>
              {APPLICATION_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => addEdges([{ from, to }])}>
            Add edge
          </button>
          {proposed.length > 0 && (
            <button type="button" className="secondary" onClick={() => setProposed([])}>
              Remove all
            </button>
          )}
        </div>
        <p className="muted">
          {from} → {to} {pairExists ? "is already in the current graph." : "is not in the current graph."}
        </p>

        {impacts.length > 0 ? (
          <>
            <p>
              {impacts.length} proposed, {newCount} new, {backwardCount} backward.
            </p>
            <table>
              <thead>
                <tr>
                  <th>From</th>
                  <th>To</th>
                  <th>Result</th>
                  <th>Newly reachable</th>
                  <th>Fixed-target callers</th>
                  <th>Side effects</th>
                  <th>In Sharia</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {impacts.map((r) => {
                  const v = verdict(r);
                  return (
                    <tr key={edgeKey(r.edge)}>
                      <td>
                        <code>{r.edge.from}</code>
                      </td>
                      <td>
                        <code>{r.edge.to}</code>
                      </td>
                      <td className={v.cls}>{v.label}</td>
                      <td>{r.newlyReachable.length}</td>
                      <td>{r.fixedCallers.length}</td>
                      <td>{r.sideEffects.length}</td>
                      <td>{r.inSharia ? "Yes" : "No"}</td>
                      <td>
                        <button type="button" className="secondary" onClick={() => removeEdge(r.edge)}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        ) : (
          <p className="muted">No proposed edges yet. Pick a from and a to status, then press Add edge.</p>
        )}
      </section>

      <section className="card">
        <h2>Load a proposed edge list (optional)</h2>
        <p className="muted">
          This JSON shape belongs to this page only. Onboarding does not read a published edge file today. Accepted:{" "}
          <code>{'{"edges":[{"from":"A","to":"B"}]}'}</code>, <code>{'[{"from":"A","to":"B"}]'}</code> or{" "}
          <code>{'[["A","B"]]'}</code>. Download the baseline to start from the current graph.
        </p>
        <div className="row">
          <label className="inline">
            <input type="radio" checked={listMode === "extra"} onChange={() => setListMode("extra")} />
            Extra edges only
          </label>
          <label className="inline">
            <input type="radio" checked={listMode === "full"} onChange={() => setListMode("full")} />
            Full edge list (also checks for missing baseline edges)
          </label>
        </div>
        <textarea
          rows={6}
          value={listText}
          placeholder='{"edges":[{"from":"SURVEY","to":"CANCEL"}]}'
          onChange={(e) => setListText(e.target.value)}
        />
        <div className="row">
          <button type="button" onClick={() => loadList(listText)} disabled={!listText.trim()}>
            Load proposed list
          </button>
          <label className="inline">
            Or pick a file
            <input type="file" accept=".json,application/json" onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
          <button type="button" className="secondary" onClick={downloadBaseline}>
            Download baseline JSON
          </button>
        </div>
        {listErrors.length > 0 && (
          <div className="banner error">
            {listErrors.map((e) => (
              <div key={e}>{e}</div>
            ))}
          </div>
        )}
        {comparison && (
          <div className={`banner ${comparison.missing.length ? "error" : ""}`}>
            {comparison.missing.length === 0 ? (
              <div>The loaded list has every baseline edge. No existing flow loses a move.</div>
            ) : (
              <>
                <div>
                  The loaded list is missing {comparison.missing.length} baseline edges. Each missing edge would block a
                  move that works today:
                </div>
                <ul>
                  {comparison.missing.map((e) => (
                    <li key={edgeKey(e)}>
                      <code>
                        {e.from} → {e.to}
                      </code>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div>{comparison.extra.length} edges in the list are not in the baseline. They were added above.</div>
          </div>
        )}
      </section>

      {impacts.map((r) => (
        <ImpactCard key={edgeKey(r.edge)} r={r} onRemove={() => removeEdge(r.edge)} />
      ))}

      <section className="card">
        <h2>Baseline: current ApplicationFormSM edges ({BASELINE.length})</h2>
        <p className="muted">
          Copied from <code>ApplicationFormSM.java</code> at <code>{ONBOARDING_COMMIT_SHORT}</code>. Each row is a from
          status and every status it can move to directly.
        </p>
        <details>
          <summary>Show the baseline edge table</summary>
          <table>
            <thead>
              <tr>
                <th>From</th>
                <th>Can move to</th>
              </tr>
            </thead>
            <tbody>
              {groupByFrom(BASELINE).map(([f, targets]) => (
                <tr key={f}>
                  <td>
                    <code>{f}</code>
                  </td>
                  <td>
                    <StatusList items={targets} empty="" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <details>
          <summary>Show ShariaApplicationFormSM edges ({SHARIA.length}), for comparison only</summary>
          <table>
            <thead>
              <tr>
                <th>From</th>
                <th>Can move to</th>
              </tr>
            </thead>
            <tbody>
              {groupByFrom(SHARIA).map(([f, targets]) => (
                <tr key={f}>
                  <td>
                    <code>{f}</code>
                  </td>
                  <td>
                    <StatusList items={targets} empty="" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <details>
          <summary>Call sites that take the target from input ({DYNAMIC.length})</summary>
          <CallerTable rows={DYNAMIC} />
        </details>
      </section>
    </main>
  );
}
