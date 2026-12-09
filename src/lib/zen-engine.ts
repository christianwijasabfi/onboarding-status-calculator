type ZenEngineCtor = new () => {
  createDecision: (content: Uint8Array) => { evaluate: (ctx: Record<string, unknown>) => Promise<unknown> };
  dispose: () => void;
};

let ZenEngine: ZenEngineCtor | null = null;

async function loadZenEngine(): Promise<ZenEngineCtor> {
  if (!ZenEngine) {
    const mod = await import("@gorules/zen-engine");
    ZenEngine = mod.ZenEngine as ZenEngineCtor;
  }
  return ZenEngine;
}

export type JdmDocument = {
  nodes?: unknown[];
  edges?: unknown[];
  contentType?: string;
  [key: string]: unknown;
};

export function parseJdmJson(text: string): JdmDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Not valid JSON: ${message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("JDM must be a JSON object.");
  }
  const doc = parsed as JdmDocument;
  if (!Array.isArray(doc.nodes)) {
    throw new Error("JDM is missing a nodes array.");
  }
  return doc;
}

function toBytes(jdm: JdmDocument): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(jdm));
}

export async function evaluateJdm(
  jdm: JdmDocument,
  context: Record<string, unknown>,
): Promise<unknown> {
  const Engine = await loadZenEngine();
  const engine = new Engine();
  try {
    const decision = engine.createDecision(toBytes(jdm));
    return await decision.evaluate(context);
  } finally {
    engine.dispose();
  }
}
