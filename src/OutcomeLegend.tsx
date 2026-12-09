import { OUTCOME_GUIDE_ROWS } from "./lib/outcome-guide";

export function OutcomeLegend() {
  return (
    <div className="outcome-legend">
      <h3>Outcome states</h3>
      <p className="muted">
        The colored box is the onboarding process result (skip guard + ApplicationFormSM), not a
        GoRules output. Labels below are this calculator&apos;s names; the log column is{" "}
        <code>application_form_lora_event_log.outcome</code>.
      </p>
      <table>
        <thead>
          <tr>
            <th>Label</th>
            <th>Log value</th>
            <th>Meaning</th>
          </tr>
        </thead>
        <tbody>
          {OUTCOME_GUIDE_ROWS.map((row) => (
            <tr key={row.kind}>
              <td>
                <code>{row.kind}</code>
              </td>
              <td>
                <code>{row.logValue}</code>
              </td>
              <td>{row.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
