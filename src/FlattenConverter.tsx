import { useMemo, useState } from "react";
import { convertFlattenObject, FLATTEN_CONVERTER_SAMPLE } from "./lib/outcome";

const SAMPLE_TEXT = JSON.stringify(FLATTEN_CONVERTER_SAMPLE, null, 2);

export function FlattenConverter() {
  const [text, setText] = useState(SAMPLE_TEXT);
  const [applyDenyList, setApplyDenyList] = useState(true);
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(() => {
    try {
      return { value: JSON.parse(text) as unknown, error: null as string | null };
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [text]);

  const result = parsed.error ? null : convertFlattenObject(parsed.value, applyDenyList);
  const pretty = result ? JSON.stringify(result.input, null, 2) : "";

  async function copyMap() {
    if (!pretty) return;
    try {
      await navigator.clipboard.writeText(pretty);
    } catch {
      const area = document.createElement("textarea");
      area.value = pretty;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="card" id="flatten-converter">
      <h2>Flatten converter</h2>
      <p className="muted">
        Paste any JSON object (a LORA <code>values</code> block or a whole event body). Nested
        leaves become the full path joined with <code>_</code>. Same flatten path as event
        derivation.
      </p>
      <label htmlFor="flatten-json">JSON input</label>
      <textarea
        id="flatten-json"
        className="event-json"
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
      />
      <div className="row">
        <label className="inline">
          <input
            type="checkbox"
            checked={applyDenyList}
            onChange={(e) => setApplyDenyList(e.target.checked)}
          />
          Apply deny-list
        </label>
        <button type="button" className="secondary" onClick={() => setText(SAMPLE_TEXT)}>
          Reset sample
        </button>
      </div>
      {parsed.error ? <div className="banner error">Not valid JSON: {parsed.error}</div> : null}
      {result ? (
        <>
          <div className="row" style={{ alignItems: "center" }}>
            <h3 style={{ margin: 0 }}>Flat key map</h3>
            <button type="button" className="secondary" onClick={() => void copyMap()}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre>{pretty}</pre>
          {result.flattenDropped.length ? (
            <p className="banner warn">
              Dropped arrays/nulls:{" "}
              <code>
                {result.flattenDropped.map((item) => `${item.key} (${item.reason})`).join(", ")}
              </code>
            </p>
          ) : (
            <p className="muted">No arrays or nulls dropped.</p>
          )}
          {result.collisions.length ? (
            <p className="banner warn">
              Collisions (winner listed):{" "}
              {result.collisions.map((item) => (
                <code key={item.key} style={{ display: "block" }}>
                  {item.key}: {JSON.stringify(item.winner)} won over{" "}
                  {item.losers.map((loser) => JSON.stringify(loser)).join(", ")}
                </code>
              ))}
            </p>
          ) : (
            <p className="muted">No key collisions.</p>
          )}
          {applyDenyList ? (
            result.droppedKeys.length ? (
              <p className="banner warn">
                Dropped by deny-list: <code>{result.droppedKeys.join(", ")}</code>
              </p>
            ) : (
              <p className="muted">No deny-list keys dropped.</p>
            )
          ) : (
            <p className="muted">Deny-list off — denied keys stay in the map.</p>
          )}
        </>
      ) : null}
    </section>
  );
}
