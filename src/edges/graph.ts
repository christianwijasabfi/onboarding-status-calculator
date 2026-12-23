import { APPLICATION_STATUSES, type ApplicationStatus } from "../sm/statuses";
import { SHARIA_PAIRS } from "../sm/sharia-transitions";
import { PRODUCTION_CHAINS, PRODUCTION_PAIRS } from "../sm/transitions";

export type Edge = { from: ApplicationStatus; to: ApplicationStatus };
export type Graph = Map<ApplicationStatus, Set<ApplicationStatus>>;

export function edgeKey(edge: Edge): string {
  return `${edge.from}->${edge.to}`;
}

const STATUS_ORDER = new Map<string, number>(APPLICATION_STATUSES.map((s, i) => [s, i]));

/** Sort statuses by enum order, so lists stay stable between runs. */
export function sortStatuses(list: Iterable<ApplicationStatus>): ApplicationStatus[] {
  return [...list].sort((a, b) => (STATUS_ORDER.get(a) ?? 0) - (STATUS_ORDER.get(b) ?? 0));
}

export function sortEdges(edges: Edge[]): Edge[] {
  return [...edges].sort(
    (a, b) =>
      (STATUS_ORDER.get(a.from) ?? 0) - (STATUS_ORDER.get(b.from) ?? 0) ||
      (STATUS_ORDER.get(a.to) ?? 0) - (STATUS_ORDER.get(b.to) ?? 0),
  );
}

function dedupe(edges: Edge[]): Edge[] {
  const seen = new Map<string, Edge>();
  for (const e of edges) seen.set(edgeKey(e), e);
  return sortEdges([...seen.values()]);
}

/** Expand addTransitions(List...) chains the same way AbstractSM does: consecutive groups are fully connected. */
export function expandChains(chains: ApplicationStatus[][][]): Edge[] {
  const out: Edge[] = [];
  for (const chain of chains) {
    for (let i = 0; i < chain.length - 1; i++) {
      for (const from of chain[i]) {
        for (const to of chain[i + 1]) out.push({ from, to });
      }
    }
  }
  return out;
}

/** Current production ApplicationFormSM edges (the baseline), unique and sorted. */
export function baselineEdges(): Edge[] {
  return dedupe([
    ...expandChains(PRODUCTION_CHAINS),
    ...PRODUCTION_PAIRS.map(([from, to]) => ({ from, to })),
  ]);
}

/** ShariaApplicationFormSM edges, a separate graph. */
export function shariaEdges(): Edge[] {
  return dedupe(SHARIA_PAIRS.map(([from, to]) => ({ from, to })));
}

export function buildGraph(edges: Edge[]): Graph {
  const g: Graph = new Map();
  for (const { from, to } of edges) {
    let set = g.get(from);
    if (!set) {
      set = new Set();
      g.set(from, set);
    }
    set.add(to);
  }
  return g;
}

/** Same check as AbstractSM.allowTransition: does the directed edge exist. */
export function hasEdge(g: Graph, from: ApplicationStatus, to: ApplicationStatus): boolean {
  return g.get(from)?.has(to) ?? false;
}

/** Statuses reachable from start by one or more moves. Start is included only if a loop leads back to it. */
export function reachableFrom(g: Graph, start: ApplicationStatus): Set<ApplicationStatus> {
  const seen = new Set<ApplicationStatus>();
  const stack: ApplicationStatus[] = [...(g.get(start) ?? [])];
  while (stack.length) {
    const node = stack.pop()!;
    if (seen.has(node)) continue;
    seen.add(node);
    for (const next of g.get(node) ?? []) if (!seen.has(next)) stack.push(next);
  }
  return seen;
}

/** Shortest path from start to goal (both included), or null. Neighbours are visited in enum order. */
export function shortestPath(
  g: Graph,
  start: ApplicationStatus,
  goal: ApplicationStatus,
): ApplicationStatus[] | null {
  if (start === goal) return [start];
  const prev = new Map<ApplicationStatus, ApplicationStatus>();
  const queue: ApplicationStatus[] = [start];
  const seen = new Set<ApplicationStatus>([start]);
  while (queue.length) {
    const node = queue.shift()!;
    for (const next of sortStatuses(g.get(node) ?? [])) {
      if (seen.has(next)) continue;
      seen.add(next);
      prev.set(next, node);
      if (next === goal) {
        const path: ApplicationStatus[] = [goal];
        let cur = goal;
        while (prev.has(cur)) {
          cur = prev.get(cur)!;
          path.unshift(cur);
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

/** Every status that appears in at least one edge, in enum order. */
export function statusesInEdges(edges: Edge[]): ApplicationStatus[] {
  const set = new Set<ApplicationStatus>();
  for (const e of edges) {
    set.add(e.from);
    set.add(e.to);
  }
  return sortStatuses(set);
}
