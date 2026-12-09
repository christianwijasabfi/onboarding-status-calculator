/** Relative URL that works with Vite `base: "./"` and Hostinger subfolders. */
export function publicUrl(path: string): string {
  const base = import.meta.env.BASE_URL || "./";
  const rel = path.replace(/^\//, "");
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}${rel}`;
}

export const GORULES_DOWNLOADS = {
  zip: publicUrl("downloads/gorules-lora-status-mapping.zip"),
  decision: publicUrl("downloads/gorules/lora_status_mapping.json"),
  samples: publicUrl("downloads/gorules/lora_status_mapping.samples.json"),
  cases: publicUrl("downloads/gorules/lora_status_mapping.test-cases.csv"),
};

export const POC_RULE_VERSION = "2026-12-09-poc";
export const POC_CASE_COUNT = 154;
export const POC_SAMPLE_COUNT = 42;
