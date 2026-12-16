import { describe, expect, it } from "vitest";
import { CALLER_SITES, dynamicCallers, fixedCallersFor } from "./callers";
import { baselineEdges, edgeKey, shariaEdges } from "./graph";
import { analyzeEdge, baselineAsJson, compareFullList, getBaseline, parseEdgeList } from "./impact";
import { SIDE_EFFECTS, sideEffectsFor } from "./side-effects";
import { isApplicationStatus } from "../sm/statuses";
import { createProductionStateMachine } from "../sm/application-form-sm";

const site = (s: { file: string; line: number }) => `${s.file}:${s.line}`;

describe("baseline", () => {
  it("has the 107 unique ApplicationFormSM edges and matches the existing SM port", () => {
    const edges = baselineEdges();
    expect(edges).toHaveLength(107);
    const sm = createProductionStateMachine();
    for (const e of edges) expect(sm.canTransition(e.from, e.to)).toBe(true);
    const count = (["CREATED", "SURVEY", "APPROVED"] as const).reduce((n, s) => n + sm.allowedTargets(s).length, 0);
    expect(count).toBe(edges.filter((e) => ["CREATED", "SURVEY", "APPROVED"].includes(e.from)).length);
  });

  it("keeps the Sharia graph separate (77 edges)", () => {
    expect(shariaEdges()).toHaveLength(77);
  });
});

describe("analyzeEdge", () => {
  it("marks an existing edge as no impact", () => {
    const r = analyzeEdge({ from: "SURVEY", to: "APPROVED" });
    expect(r.exists).toBe(true);
    expect(r.backward).toBe(false);
    expect(r.newlyReachable).toEqual([]);
    expect(r.upstreamAffected).toEqual([]);
  });

  it("finds a new forward edge and what it makes reachable", () => {
    const r = analyzeEdge({ from: "REJECTED_BLACKLIST_AREA", to: "CANCEL" });
    expect(r.exists).toBe(false);
    expect(r.backward).toBe(false);
    expect(r.backwardPath).toBeNull();
    expect(r.newlyReachable).toEqual(["CANCEL"]);
    expect(r.upstreamAffected).toEqual(["REJECTED_BLACKLIST_AREA"]);
  });

  it("finds a backward edge against an existing move", () => {
    const r = analyzeEdge({ from: "APPROVED", to: "SURVEY" });
    expect(r.exists).toBe(false);
    expect(r.backward).toBe(true);
    expect(r.backwardPath).toEqual(["SURVEY", "APPROVED"]);
  });

  it("finds a cycle through a long path and the statuses it opens", () => {
    const r = analyzeEdge({ from: "DISBURSED", to: "CREATED" });
    expect(r.backward).toBe(true);
    expect(r.backwardPath?.[0]).toBe("CREATED");
    expect(r.backwardPath?.at(-1)).toBe("DISBURSED");
    expect(r.newlyReachable).toContain("CREATED");
    expect(r.newlyReachable).toContain("DISBURSED");
    expect(r.upstreamAffected).toContain("APPROVED");
  });

  it("treats a self loop as backward", () => {
    const r = analyzeEdge({ from: "CANCEL", to: "CANCEL" });
    expect(r.selfLoop).toBe(true);
    expect(r.backward).toBe(true);
  });

  it("flags a loop that appears only with the other proposed edges", () => {
    const a = { from: "REJECTED_BLACKLIST_AREA", to: "CANCEL" } as const;
    const b = { from: "CANCEL", to: "REJECTED_BLACKLIST_AREA" } as const;
    expect(analyzeEdge(b).backward).toBe(false);
    const r = analyzeEdge(b, [a, b]);
    expect(r.backward).toBe(false);
    expect(r.backwardWithOtherProposals).toBe(true);
  });

  it("reports whether the same move exists in the Sharia graph", () => {
    expect(analyzeEdge({ from: "CREATED", to: "LEAD_RESERVED" }).inSharia).toBe(true);
    expect(analyzeEdge({ from: "PENDING", to: "VERIFIED" }).inSharia).toBe(false);
  });

  it("lists side effects of the target status from code", () => {
    const approved = analyzeEdge({ from: "SURVEY", to: "APPROVED" }).sideEffects;
    expect(approved.some((s) => s.effect.includes("onboarding general event"))).toBe(true);
    for (const status of ["CANCEL", "REJECTED", "LEAD_EXPIRED"] as const) {
      expect(sideEffectsFor(status).some((s) => s.effect.includes("No Deal"))).toBe(true);
    }
    expect(sideEffectsFor("RESCORING")).toEqual([]);
  });
});

describe("callers", () => {
  it("is stable and sorted by file and line", () => {
    const first = fixedCallersFor("CANCEL").map(site);
    expect(fixedCallersFor("CANCEL").map(site)).toEqual(first);
    expect([...first].sort((a, b) => {
      const [fa, la] = a.split(":");
      const [fb, lb] = b.split(":");
      return fa.localeCompare(fb) || Number(la) - Number(lb);
    })).toEqual(first);
    expect(first).toEqual([
      "nats/lora/LoraApplicationFormStatusService.java:235",
      "nats/lora/LoraApplicationFormStatusService.java:267",
      "services/applications/AbstractStatusApplication.java:35",
      "services/applications/CancelPostSubmissionStatusImpl.java:57",
      "services/applications/CancelStatusImpl.java:82",
      "services/impl/LoanManagerImpl.java:10249",
      "services/impl/LoanManagerImpl.java:10465",
      "services/impl/MultiAssetLoanManagerImpl.java:1426",
      "services/ro/RoServiceImpl.java:293",
    ]);
  });

  it("includes the known allowTransition callers", () => {
    const direct = CALLER_SITES.filter((s) => s.call === "allowTransition").map(site).sort();
    expect(direct).toEqual([
      "nats/lora/LoraApplicationFormStatusService.java:109",
      "nats/lora/LoraApplicationFormStatusService.java:179",
      "nats/lora/LoraApplicationFormStatusService.java:235",
      "services/applications/AbstractStatusApplication.java:35",
      "services/impl/LoanManagerImpl.java:1548",
      "services/impl/LoanManagerImpl.java:1574",
      "services/impl/LoanManagerImpl.java:1934",
      "services/impl/LoanManagerImpl.java:788",
      "services/mkyc/MkycServiceImpl.java:233",
    ]);
    expect(dynamicCallers().map(site)).toContain("nats/lora/LoraApplicationFormStatusService.java:109");
  });

  it("has unique sites with real statuses", () => {
    const keys = CALLER_SITES.map(site);
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of CALLER_SITES) {
      if (s.targets !== "dynamic") for (const t of s.targets) expect(isApplicationStatus(t)).toBe(true);
    }
    for (const s of SIDE_EFFECTS) expect(isApplicationStatus(s.status)).toBe(true);
  });
});

describe("proposed edge list", () => {
  it("reads the three accepted shapes", () => {
    expect(parseEdgeList('{"edges":[{"from":"CREATED","to":"CANCEL"}]}').edges).toEqual([{ from: "CREATED", to: "CANCEL" }]);
    expect(parseEdgeList('[{"from":"CREATED","to":"CANCEL"}]').edges).toHaveLength(1);
    expect(parseEdgeList('[["CREATED","CANCEL"],["CREATED","CANCEL"]]').edges).toHaveLength(1);
  });

  it("reports bad rows and unknown statuses", () => {
    const r = parseEdgeList('[["CREATED","NOPE"],{"x":1}]');
    expect(r.edges).toEqual([]);
    expect(r.errors).toHaveLength(2);
    expect(parseEdgeList("not json").errors[0]).toMatch(/Not valid JSON/);
  });

  it("round trips the baseline with no mismatch", () => {
    const parsed = parseEdgeList(baselineAsJson());
    expect(parsed.errors).toEqual([]);
    expect(compareFullList(parsed.edges)).toEqual({ missing: [], extra: [] });
  });

  it("shows a missing baseline edge and an extra edge", () => {
    const base = getBaseline();
    const dropped = base[0];
    const list = [...base.slice(1), { from: "REJECTED_BLACKLIST_AREA", to: "CANCEL" } as const];
    const r = compareFullList(list);
    expect(r.missing.map(edgeKey)).toEqual([edgeKey(dropped)]);
    expect(r.extra.map(edgeKey)).toEqual(["REJECTED_BLACKLIST_AREA->CANCEL"]);
  });
});
