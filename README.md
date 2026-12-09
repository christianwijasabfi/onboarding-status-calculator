# Onboarding status calculator

Static, browser-only testing tool for a planned bravo-onboarding-service flow:

1. A LORA loan event is evaluated by a GoRules JDM decision.
2. The decision may return `target_status` (absent/null means no suggestion).
3. Onboarding would save that status only if `ApplicationFormSM` allows the move from the current application status.
4. If the decision returns `skip_when_current_in` and the current status is in that list, the suggestion is skipped **before** the state machine (`SKIPPED_BY_GUARD`).

Nothing is persisted. There is no backend and no database. The only network activity is loading the app (and its bundled WASM). Bundled rule files are **example data** or a **BAE-4784 PoC mapping (2026-12-09)**, not published BFI production rules. Do not put personal data into the page.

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

Decision **input** is built from `event_type`, `loan_status`, `task_type`, `assistance_channel`, `survey_location_type`, plus extra payload JSON. Current onboarding status is **not** sent to the decision.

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
- `src/lib/outcome.test.ts` — APPLIED / BLOCKED / guard / input shape.
- `src/lib/zen-engine.test.ts` — example JDM and BAE-4784 PoC mapping (rule_version `2026-12-09-poc`) against zen-engine 2.1.12, including the 149-row CSV.

Optional browser check (needs Chrome and `playwright-core`):

```bash
npm run build && npm run preview
npx playwright-core install  # or use system Google Chrome
node scripts/browser-e2e.mjs
```

## Deploy

This is a static Vite app (`dist/`). Any static host works **if** it sends:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

`public/_headers` is for Cloudflare Pages / Netlify. `vercel.json` is for Vercel.

Cloudflare Pages example:

```bash
npm run build
npx wrangler pages deploy dist --project-name onboarding-status-calculator
```

GitHub Pages cannot set those headers, so the WASM engine may fail there.

## Java SM vs its tests

See the notes in the repository README section below, duplicated for the calculator snapshot:

- The constructor in `ApplicationFormSM.java` already registers the production graph. Several tests then call `addTransitions(...)` **again** (adding `VERIFIED_LIVELINESS`, `VERIFIED_KTP`, and `USER_CONFIRMED -> APPROVED`, among others) before `build()`. Those extra edges are **not** in production `ApplicationFormSM`.
- `USER_CONFIRMED -> APPROVED` is allowed in the parameterized “positive” Java test only because of that extra chain. Production `ApplicationFormSM` does not add it (`USER_CONFIRMED` goes to survey / salestrax / cancel / expire / ready-for-go-live / rejected, not directly to `APPROVED`).
- `test_TransitionSubmittedSalestraxToSurvey_shouldSuccess` asserts `form.getStatus() == updatedForm.getStatus()` after a successful in-place update, which is tautological; the TypeScript port also asserts `SURVEY`.
- `test_CreateWithGraph` builds a tiny custom graph, not the production machine.
- Sharia statuses exist on the enum but have no edges in this SM.
- `GO_LIVE_IN_PROGRESS -> CANCEL` is not registered (unlike `GO_LIVE` / `DONE_GO_LIVE` / `APPROVED`).
