# Onboarding status calculator

Static, browser-only testing tool for a planned bravo-onboarding-service flow:

1. A LORA loan event is evaluated by a GoRules JDM decision.
2. The decision may return `target_status` (absent/null means no suggestion).
3. Onboarding would save that status only if `ApplicationFormSM` allows the move from the current application status.
4. If the decision returns `skip_when_current_in` and the current status is in that list, the suggestion is skipped **before** the state machine (`SKIPPED_BY_GUARD`).

Nothing is persisted. There is no backend and no database. The only network activity is loading the app (and its bundled WASM). Bundled rule files are **example data** or a **PoC mapping (rule_version 2026-12-09-poc)**, not published BFI production rules. Do not put personal data into the page.

The same guide is in the app under **How to use** (open on first visit).

## How to use

### What the calculator does

A LORA event is turned into a flat list of inputs. GoRules suggests a `target_status`. The onboarding ApplicationFormSM state machine then decides if that status can be saved. This page does not write to a database. It only shows what onboarding would do.

### Outcome states

The colored box is the **onboarding process result** (skip guard + ApplicationFormSM), not a field GoRules returns. Calculator labels stay the same; the log column is `application_form_lora_event_log.outcome`.

| Label | Log value | Meaning |
| --- | --- | --- |
| `APPLIED` | `APPLIED` | GoRules suggested `target_status`, current status is not in `skip_when_current_in`, and ApplicationFormSM allows current → target, so onboarding writes the target status. Not quarantined. |
| `NO_CHANGE` | `SKIPPED_BY_GUARD` | The form is already at `target_status`. Status unchanged. Not quarantined. |
| `SKIPPED_BY_GUARD` | `SKIPPED_BY_GUARD` | Current status is in `skip_when_current_in`. Status unchanged. Not quarantined. |
| `NO_SUGGESTION` | `IGNORED_BY_FILTER` | No rule gave a target (R01, R03, R03B, R06B, R14, R15, R99), or (in onboarding only) the form is unknown or not LORA-routed. Event acked. Not quarantined. |
| `BLOCKED_BY_STATE_MACHINE` | `BLOCKED_BY_STATE_MACHINE` | A target was suggested but ApplicationFormSM has no edge from current status to it. Status unchanged; event quarantined (manual replay). |
| `RULE_ENGINE_ERROR` | `RULE_ENGINE_ERROR` | Onboarding only (not fully simulated): the rule engine failed on the last delivery (deliveries 1 and 2 retry), returned a target that is not a status name, or the input builder failed. Event quarantined. This calculator shows `RULE_ENGINE_ERROR` when the JDM fails to run. |

### LORA event JSON

On first load the calculator opens a sample status-change event (`pre_qualified`, `survey_location_type` `branch`, nested `customer` with a fake `mobile_number`) and current status `USER_CONFIRMED`. It loads the bundled PoC decision and runs automatically.

Paste the event as onboarding receives it: NATS `subject` plus body `{ "timestamp": ..., "values": {...}, "tenant_values": {...} }`. Any event type may carry `document_data`. Keys may use a `$.` prefix. A real LORA body has no `subject`. Then **Sample event** supplies `event_type`. A `subject` field in the JSON still wins.

Derivation (same as planned onboarding):

1. `event_type` from the subject (`lora.loan.status_changed` → `STATUS_CHANGED`, and so on).
2. Flatten nested objects; join the path with `_`; strip a leading `$.`; drop arrays and nulls. A real top-level key wins over a nested path that flattens to the same name.
3. Read `document_data` on every event type. Merge `document_data`, then `tenant_values`, then `values` (values wins over tenant_values; both win over document_data).
4. Core keys win over everything: `event_type`, `loan_status` (from `document_status` if needed), `task_type`, `assistance_channel`, `survey_location_type`.
5. Apply the deny-list (`name`, `phone`, `mobile`, `nik`, `email`, `address`, `others`, `catatan`, `reason`). A pattern matches a `_` token or a key suffix (lowercase). Empty or repeated tokens do not throw. Core keys are never dropped.

The derived flat decision input is shown read-only, with dropped arrays/nulls, collisions, and denied keys next to the result. Use **Sample event** to load one example per covered event type (status changes, channel, submission date, task created/assigned, nego, cancellation). Use the **Simple fields** tab to type the five core keys instead of raw JSON. Current onboarding status is not sent to GoRules. The decision maps status only (no `survey_type` output).

### Flatten converter

The **Flatten converter** panel pastes any JSON object (a LORA `values` block or a whole event body) and shows the flat key map as pretty JSON with a **Copy** button. It reuses the same flatten path as event derivation. Arrays and nulls are listed as dropped; collisions show which value won. **Apply deny-list** is on by default and lists denied keys separately. A nested sample is prefilled and converted on load.

### Bundled test cases

Load the PoC decision first. Then click **Run bundled PoC CSV** (154 cases, rule_version `2026-12-09-poc`). You can also upload your own CSV.

To change a rule: edit the table in GoRules, export JDM JSON, load it here, and run the same cases again.

### Download the files

In the app, use **Download GoRules files**. Paths (relative, so they work under a subfolder):

- `downloads/gorules-lora-status-mapping.zip`
- `downloads/gorules/lora_status_mapping.json`
- `downloads/gorules/lora_status_mapping.samples.json` (42 sample inputs)
- `downloads/gorules/lora_status_mapping.test-cases.csv` (154 cases)

The zip is also on GitHub release `build-2026-12-11`.

### Limits

The state machine copy is from bravo-onboarding-service master commit `1ab891e7b`. A new status or a new allowed edge needs an onboarding change. This app will not invent those transitions.

## Edge impact page (`edges.html`)

A second page in the same build: `edges.html`, linked from the top of the status calculator. It answers one question: what changes if we add an extra edge to ApplicationFormSM?

- The baseline is the current ApplicationFormSM graph (107 unique edges, the same copy as `src/sm/transitions.ts`). It was re-checked against bravo-onboarding-service master `e18d8de02` (release 4.65.13).
- Add one or more proposed edges (from, to), or load a proposed edge list as JSON. The JSON shape belongs to this page only; onboarding does not read a published edge file today. In "Full edge list" mode the page also lists baseline edges that the file is missing, because a missing edge would block a move that works today.
- For each proposed edge the page shows: whether it already exists, whether it is backward, which statuses become newly reachable, which onboarding call sites would start allowing the move (file and line), the side effects the code already runs when a form enters the target status (file and line), and whether the same move exists in ShariaApplicationFormSM.
- **Backward** means: in the current graph the target can already reach the from status by following existing moves, so the new edge closes a loop. A self loop counts as backward. The page also flags an edge that is backward only together with the other proposed edges.
- Sharia is a separate graph (`src/sm/sharia-transitions.ts`, 77 edges). It is shown for comparison only. A change to ApplicationFormSM does not change Sharia.
- Call sites live in `src/edges/callers.ts` and side effects in `src/edges/side-effects.ts`. Re-check their line numbers when you move the pinned onboarding commit in `src/edges/source.ts`.

## Run locally

```bash
npm install
npm test
npm run dev
```

Open the printed localhost URL. The Vite server sets `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` so the GoRules WASM engine can use `SharedArrayBuffer`.

```bash
npm run build
npm run preview
```

## GoRules engine

`@gorules/zen-engine-wasm` only evaluates expressions, not a full JDM graph. This app uses official `@gorules/zen-engine@2.1.12`, which ships a `wasm32-wasip1` browser build (`@gorules/zen-engine-wasm32-wasip1`). Node tests use the native binary of the same version (the version that already ran the BAE-4784 draft file locally).

Vite must pin `@emnapi/core` and `@emnapi/runtime` to `2.0.0-alpha.6` (see `package.json` `overrides`). Mixing those with `@emnapi/*@1.11.x` from `@napi-rs/wasm-runtime` throws `this.bridge.setLastError is not a function` and the engine never runs in the browser.

The WASM module is ~16MB. First evaluate downloads it; keep the COOP/COEP headers so `SharedArrayBuffer` works.

The default suggested-status field is `target_status` and can be changed in the UI.

Decision **input** is derived from the raw LORA event JSON (or from the simple-fields tab: `event_type`, `loan_status`, `task_type`, `assistance_channel`, `survey_location_type`, plus extra payload JSON). Current onboarding status is **not** sent to the decision. Use the flatten converter to inspect the flat key map without running GoRules.

## Refresh the state machine port

When `ApplicationFormSM` changes in bravo-onboarding-service:

1. Open `src/sm/transitions.ts`. The header names the source file and commit (`1ab891e7b` for this snapshot).
2. Replace `PRODUCTION_CHAINS` with each constructor `addTransitions(List, List, ...)` call (consecutive lists are fully connected).
3. Replace `PRODUCTION_PAIRS` with each constructor `addTransition(from, to)` call, in source order.
4. If `ApplicationForm.ApplicationStatus` changed, update `src/sm/statuses.ts`.
5. If `ApplicationFormSMTest` changed, update `src/sm/application-form-sm.test.ts` to match.
6. Ignore `ApplicationFormSMSharia`.
7. Run `npm test`.

## Tests

```bash
npm test
```

- `src/sm/application-form-sm.test.ts` — port of `ApplicationFormSMTest.java`.
- `src/lib/outcome.test.ts` — APPLIED / BLOCKED / guard / input shape, flatten converter, deny-list patterns.
- `src/lib/outcome-guide.test.ts` — each outcome has an explanation and TRD log mapping.
- `src/lib/lora-event.test.ts` — raw event flatten, `$.` keys, collisions, arrays, deny-list, document_data on every event type, and every bundled sample evaluates.
- `src/edges/impact.test.ts` — edge impact logic: existing edge, new forward edge, backward edge, cycle, self loop, combined loop, Sharia lookup, stable caller list, proposed list parsing and baseline mismatch.
- `src/lib/zen-engine.test.ts` — example JDM and bundled PoC mapping (rule_version `2026-12-09-poc`) against zen-engine 2.1.12, including the 154-row CSV and zip/JSON presence.

Optional browser check (needs Chrome and `playwright-core`):

```bash
npm run build && npm run preview
npx playwright-core install  # or use system Google Chrome
node scripts/browser-e2e.mjs
```

## Deploy to Hostinger

The owner hosts on Hostinger shared hosting (Apache/LiteSpeed). There is no Node on the server: upload the built `dist/` files (including `.htaccess`) via FTP/FTPS or hPanel File Manager.

### FTP details in hPanel

1. Log in to [hPanel](https://hpanel.hostinger.com).
2. Open **Files → FTP Accounts** (or **Websites → Manage → FTP Accounts**).
3. Note **FTP hostname** (often `ftp.yourdomain.com`), **username**, and **password**. Port is usually `21` with explicit FTPS.
4. The web root is typically `public_html`. For a subfolder site, use `public_html/calculator` (create the folder first).

Copy `.env.hostinger.example` to `.env.hostinger` (gitignored) and fill those values. Do not commit the password file.

### One-command deploy (FTPS)

On the Mac:

```bash
brew install lftp    # once, if lftp is missing
chmod +x scripts/deploy-hostinger.sh
./scripts/deploy-hostinger.sh
```

The script runs `npm ci`, `npm test`, and `npm run build`, then `lftp mirror -R --delete` of `dist/` to `HOSTINGER_REMOTE_DIR` (default `public_html`). Add `--dry-run` to print the mirror plan without changing the server. If env vars are unset, it prompts; the password is hidden and never printed.

### Zip for File Manager

```bash
./scripts/deploy-hostinger.sh --zip
```

That writes `onboarding-status-calculator-dist.zip`. In File Manager, open `public_html` (or `public_html/calculator`), upload the zip, extract it there so `.htaccess` sits next to `index.html`.

### Subfolder (`https://domain/calculator/`)

The default Vite `base` is `./`, so asset and WASM URLs are relative to `index.html` and work under a subpath. Upload `dist/` into `public_html/calculator` (set `HOSTINGER_REMOTE_DIR=public_html/calculator`).

To bake an absolute prefix instead:

```bash
BASE_PATH=/calculator/ npm run build
```

### Verify headers and the engine

```bash
curl -sI https://YOUR_DOMAIN/ | grep -iE 'cross-origin|content-type'
curl -sI https://YOUR_DOMAIN/assets/zen-engine.wasm32-wasip1-*.wasm | grep -iE 'cross-origin|content-type'
```

You want `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, and `Content-Type: application/wasm` on the `.wasm` file.

Then open the site, click **Load BAE-4784 PoC mapping (2026-12-09)**, **Run decision**, and confirm an outcome (not a WASM/header error). First run downloads ~16MB of WASM.

The engine is the in-page WASI module plus that one `.wasm` file. There is no extra worker script to upload; `.htaccess` applies the isolation headers to every file in the folder, including JS and WASM.

### Other static hosts

`public/_headers` is for Cloudflare Pages / Netlify. `vercel.json` is for Vercel. GitHub Pages cannot set COOP/COEP, so the WASM engine may fail there.

## Java SM vs its tests

See the notes in the repository README section below, duplicated for the calculator snapshot:

- The constructor in `ApplicationFormSM.java` already registers the production graph. Several tests then call `addTransitions(...)` **again** (adding `VERIFIED_LIVELINESS`, `VERIFIED_KTP`, and `USER_CONFIRMED -> APPROVED`, among others) before `build()`. Those extra edges are **not** in production `ApplicationFormSM`.
- `USER_CONFIRMED -> APPROVED` is allowed in the parameterized “positive” Java test only because of that extra chain. Production `ApplicationFormSM` does not add it (`USER_CONFIRMED` goes to survey / salestrax / cancel / expire / ready-for-go-live / rejected, not directly to `APPROVED`).
- `test_TransitionSubmittedSalestraxToSurvey_shouldSuccess` asserts `form.getStatus() == updatedForm.getStatus()` after a successful in-place update, which is tautological; the TypeScript port also asserts `SURVEY`.
- `test_CreateWithGraph` builds a tiny custom graph, not the production machine.
- Sharia statuses exist on the enum but have no edges in this SM.
- `GO_LIVE_IN_PROGRESS -> CANCEL` is not registered (unlike `GO_LIVE` / `DONE_GO_LIVE` / `APPROVED`).
