import { isApplicationStatus, type ApplicationStatus } from "../sm/statuses";
import { dynamicCallers, fixedCallersFor, type CallerSite } from "./callers";
import {
  baselineEdges,
  buildGraph,
  edgeKey,
  hasEdge,
  reachableFrom,
  shariaEdges,
  shortestPath,
  sortEdges,
  sortStatuses,
  type Edge,
  type Graph,
} from "./graph";
import { sideEffectsFor, type SideEffect } from "./side-effects";

export type EdgeImpact = {
  edge: Edge;
  /** The directed edge is already in the baseline, so nothing changes. */
  exists: boolean;
  selfLoop: boolean;
  /**
   * Backward: in the baseline, the target can already reach the from status by
   * following existing moves. The new edge points against that path and closes a loop.
   */
  backward: boolean;
  /** Existing path from the target back to the from status, when backward. */
  backwardPath: ApplicationStatus[] | null;
  /** Backward only when the other proposed edges are added too. */
  backwardWithOtherProposals: boolean;
  /** Statuses the from status can reach only because of this edge. */
  newlyReachable: ApplicationStatus[];
  /** Statuses (the from status included) whose set of reachable statuses grows because of this edge. */
  upstreamAffected: ApplicationStatus[];
  fixedCallers: CallerSite[];
  dynamicCallers: CallerSite[];
  sideEffects: SideEffect[];
  inSharia: boolean;
};

const BASELINE = baselineEdges();
const BASELINE_GRAPH = buildGraph(BASELINE);
const SHARIA_GRAPH = buildGraph(shariaEdges());

export function getBaseline(): Edge[] {
  return BASELINE;
}

function withEdges(g: Graph, edges: Edge[]): Graph {
  const copy: Graph = new Map([...g].map(([k, v]) => [k, new Set(v)]));
  for (const { from, to } of edges) {
    let set = copy.get(from);
    if (!set) {
      set = new Set();
      copy.set(from, set);
    }
    set.add(to);
  }
  return copy;
}

/** Impact of one proposed edge. `others` are the other proposed edges, used only for the combined backward flag. */
export function analyzeEdge(edge: Edge, others: Edge[] = [], baseline: Graph = BASELINE_GRAPH, sharia: Graph = SHARIA_GRAPH): EdgeImpact {
  const { from, to } = edge;
  const exists = hasEdge(baseline, from, to);
  const selfLoop = from === to;
  const backwardPath = selfLoop ? [from] : shortestPath(baseline, to, from);
  const backward = !exists && backwardPath !== null;
  const combined = withEdges(baseline, others.filter((o) => edgeKey(o) !== edgeKey(edge)));
  const backwardWithOtherProposals = !exists && !backward && shortestPath(combined, to, from) !== null;

  let newlyReachable: ApplicationStatus[] = [];
  let upstreamAffected: ApplicationStatus[] = [];
  if (!exists) {
    const after = withEdges(baseline, [edge]);
    const before = reachableFrom(baseline, from);
    newlyReachable = sortStatuses([...reachableFrom(after, from)].filter((s) => !before.has(s)));
    const nodes = new Set<ApplicationStatus>([from]);
    for (const [k, v] of baseline) {
      nodes.add(k);
      for (const n of v) nodes.add(n);
    }
    upstreamAffected = sortStatuses(
      [...nodes].filter((n) => n === from || reachableFrom(baseline, n).has(from)).filter((n) => {
        const b = reachableFrom(baseline, n);
        const a = reachableFrom(after, n);
        return a.size > b.size;
      }),
    );
  }

  return {
    edge,
    exists,
    selfLoop,
    backward,
    backwardPath: backward ? backwardPath : null,
    backwardWithOtherProposals,
    newlyReachable,
    upstreamAffected,
    fixedCallers: fixedCallersFor(to),
    dynamicCallers: dynamicCallers(),
    sideEffects: sideEffectsFor(to),
    inSharia: hasEdge(sharia, from, to),
  };
}

export type ListComparison = {
  /** Baseline edges missing from the loaded list. Each one would block a move that works today. */
  missing: Edge[];
  /** Edges in the loaded list that are not in the baseline. */
  extra: Edge[];
};

/** Compare a full proposed edge list with the baseline. */
export function compareFullList(list: Edge[], baseline: Edge[] = BASELINE): ListComparison {
  const listKeys = new Set(list.map(edgeKey));
  const baseKeys = new Set(baseline.map(edgeKey));
  return {
    missing: sortEdges(baseline.filter((e) => !listKeys.has(edgeKey(e)))),
    extra: sortEdges(dedupeEdges(list.filter((e) => !baseKeys.has(edgeKey(e))))),
  };
}

function dedupeEdges(edges: Edge[]): Edge[] {
  const m = new Map<string, Edge>();
  for (const e of edges) m.set(edgeKey(e), e);
  return [...m.values()];
}

export type ParsedEdgeList = { edges: Edge[]; errors: string[] };

/**
 * Parse a proposed edge list. This is the format of this page only, not a
 * format that onboarding reads today. Accepted shapes:
 *   {"edges": [{"from": "A", "to": "B"}, ...]}
 *   [{"from": "A", "to": "B"}, ...]
 *   [["A", "B"], ...]
 */
export function parseEdgeList(text: string): ParsedEdgeList {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { edges: [], errors: [`Not valid JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  const rows: unknown =
    data && typeof data === "object" && !Array.isArray(data) && "edges" in data
      ? (data as { edges: unknown }).edges
      : data;
  if (!Array.isArray(rows)) {
    return { edges: [], errors: ['Expected an array of edges, or an object with an "edges" array.'] };
  }
  const edges: Edge[] = [];
  const errors: string[] = [];
  rows.forEach((row, i) => {
    let from: unknown;
    let to: unknown;
    if (Array.isArray(row) && row.length === 2) {
      [from, to] = row;
    } else if (row && typeof row === "object" && "from" in row && "to" in row) {
      from = (row as { from: unknown }).from;
      to = (row as { to: unknown }).to;
    } else {
      errors.push(`Row ${i + 1}: expected {"from","to"} or ["FROM","TO"].`);
      return;
    }
    if (typeof from !== "string" || !isApplicationStatus(from)) {
      errors.push(`Row ${i + 1}: unknown from status ${JSON.stringify(from)}.`);
      return;
    }
    if (typeof to !== "string" || !isApplicationStatus(to)) {
      errors.push(`Row ${i + 1}: unknown to status ${JSON.stringify(to)}.`);
      return;
    }
    edges.push({ from, to });
  });
  return { edges: dedupeEdges(edges), errors };
}

/** The baseline in the same JSON shape that parseEdgeList reads. */
export function baselineAsJson(): string {
  return JSON.stringify({ edges: BASELINE.map(({ from, to }) => ({ from, to })) }, null, 2);
}
