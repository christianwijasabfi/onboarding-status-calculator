import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_LORA_SAMPLE_ID, LORA_SAMPLES, sampleById } from "../lora/samples";
import {
  deriveFromLoraEvent,
  deriveFromLoraEventText,
  eventTypeFromSubject,
  loraEventTextHasSubject,
  MISSING_EVENT_TYPE_MESSAGE,
} from "./lora-event";
import { evaluateJdm, parseJdmJson } from "./zen-engine";

describe("eventTypeFromSubject", () => {
  it("maps NATS subjects used in the samples", () => {
    expect(eventTypeFromSubject("lora.loan.status_changed")).toBe("STATUS_CHANGED");
    expect(eventTypeFromSubject("lora.loan.assistance_channel_changed")).toBe(
      "ASSISTANCE_CHANNEL_CHANGED",
    );
    expect(
      eventTypeFromSubject(
        "events.ndf4w.internal.e7255e00-9a97-4af2-b36c-5abfb66f81be.assistance_channel_changed",
      ),
    ).toBe("ASSISTANCE_CHANNEL_CHANGED");
    expect(eventTypeFromSubject("lora.loan.submission_date_changed")).toBe("SUBMISSION_DATE_CHANGED");
    expect(eventTypeFromSubject("lora.task.created")).toBe("TASK_CREATED");
    expect(eventTypeFromSubject("lora.task.assigned")).toBe("TASK_ASSIGNED");
    expect(eventTypeFromSubject("lora.loan.nego_request")).toBe("NEGO_REQUEST");
    expect(eventTypeFromSubject("lora.loan.cancellation_request")).toBe("CANCELLATION_REQUEST");
  });
});

describe("deriveFromLoraEvent", () => {
  it("flattens nested objects, strips $., drops arrays and nulls", () => {
    const built = deriveFromLoraEvent({
      subject: "lora.loan.status_changed",
      tenant_values: {},
      values: {
        "$.document_status": "pre_qualified",
        nested: { inner: 2, skip: null, list: [1] },
        tags: ["a"],
      },
    });
    expect(built.input.event_type).toBe("STATUS_CHANGED");
    expect(built.input.loan_status).toBe("pre_qualified");
    expect(built.input.nested_inner).toBe(2);
    expect("nested_skip" in built.input).toBe(false);
    expect("nested_list" in built.input).toBe(false);
    expect("tags" in built.input).toBe(false);
  });

  it("lets values win over tenant_values, both over document_data, core keys win", () => {
    const built = deriveFromLoraEvent({
      subject: "lora.loan.status_changed",
      tenant_values: {
        document_status: "new",
        survey_location_type: "home",
        extra: "tenant",
      },
      values: {
        document_status: "pre_qualified",
        extra: "values",
      },
      document_data: {
        extra: "document",
        survey_location_type: "branch",
      },
    });
    expect(built.input.loan_status).toBe("pre_qualified");
    expect(built.input.survey_location_type).toBe("home");
    expect(built.input.extra).toBe("values");
    expect(built.input.event_type).toBe("STATUS_CHANGED");
    const extraCollision = built.collisions.find((item) => item.key === "extra");
    expect(extraCollision?.winner).toBe("values");
    expect(extraCollision?.losers).toEqual(["document", "tenant"]);
  });

  it("reads document_data on a non-status event", () => {
    const built = deriveFromLoraEvent({
      subject: "lora.task.assigned",
      values: { task_type: "SURVEY" },
      tenant_values: {},
      document_data: {
        extra_flag: true,
        task_type: "FROM_DOCUMENT",
      },
    });
    expect(built.input.event_type).toBe("TASK_ASSIGNED");
    expect(built.input.task_type).toBe("SURVEY");
    expect(built.input.extra_flag).toBe(true);
  });

  it("applies the deny-list after flatten", () => {
    const built = deriveFromLoraEvent({
      subject: "lora.loan.status_changed",
      values: {
        document_status: "pre_qualified",
        survey_location_type: "branch",
        customer: { full_name: "Sample Customer", mobile_number: "080000000000" },
      },
    });
    expect(built.input.loan_status).toBe("pre_qualified");
    expect(built.droppedKeys).toEqual(["customer_full_name", "customer_mobile_number"]);
    expect("customer_mobile_number" in built.input).toBe(false);
  });

  it("uses fallback event_type when the body has no subject", () => {
    const built = deriveFromLoraEvent(
      {
        timestamp: "2026-12-08T07:14:48.832866674Z",
        values: { "$.assistance_channel": "ONLINE" },
        tenant_values: {},
      },
      { fallbackEventType: "ASSISTANCE_CHANNEL_CHANGED" },
    );
    expect(built.input.event_type).toBe("ASSISTANCE_CHANNEL_CHANGED");
    expect(built.input.assistance_channel).toBe("ONLINE");
  });

  it("lets JSON subject win over the Sample event fallback", () => {
    const built = deriveFromLoraEvent(
      {
        subject: "lora.loan.status_changed",
        values: { "$.assistance_channel": "ONLINE" },
      },
      { fallbackEventType: "ASSISTANCE_CHANNEL_CHANGED" },
    );
    expect(built.input.event_type).toBe("STATUS_CHANGED");
  });

  it("reads a body envelope", () => {
    const built = deriveFromLoraEvent({
      subject: "lora.task.assigned",
      body: {
        timestamp: "2026-12-09T10:00:00Z",
        values: { task_type: "SURVEY" },
        tenant_values: {},
      },
    });
    expect(built.input.event_type).toBe("TASK_ASSIGNED");
    expect(built.input.task_type).toBe("SURVEY");
  });
});

describe("deriveFromLoraEventText", () => {
  const bodyOnly = JSON.stringify({
    timestamp: "2026-12-08T07:14:48.832866674Z",
    values: { "$.assistance_channel": "ONLINE" },
    tenant_values: {},
  });

  it("detects a body with no subject", () => {
    expect(loraEventTextHasSubject(bodyOnly)).toBe(false);
    expect(
      loraEventTextHasSubject(
        JSON.stringify({
          subject: "events.ndf4w.internal.x.assistance_channel_changed",
          values: { assistance_channel: "ONLINE" },
        }),
      ),
    ).toBe(true);
  });

  it("throws when event_type is missing and there is no fallback", () => {
    expect(() => deriveFromLoraEventText(bodyOnly)).toThrow(MISSING_EVENT_TYPE_MESSAGE);
  });

  it("maps a body-only channel event with Sample event fallback to R02", async () => {
    const built = deriveFromLoraEventText(bodyOnly, {
      fallbackEventType: "ASSISTANCE_CHANNEL_CHANGED",
    });
    const jdm = parseJdmJson(
      readFileSync(resolve(process.cwd(), "public/downloads/gorules/lora_status_mapping.json"), "utf8"),
    );
    const raw = (await evaluateJdm(jdm, built.input)) as { result?: { rule_id?: string; target_status?: string } };
    expect(raw.result?.rule_id).toBe("R02");
    expect(raw.result?.target_status).toBe("VERIFIED");
  });
});

describe("bundled LORA samples", () => {
  it("has a default sample for first load", () => {
    expect(sampleById(DEFAULT_LORA_SAMPLE_ID).id).toBe("status-pre-qualified-branch");
  });

  it("evaluates every sample without error", async () => {
    const jdm = parseJdmJson(
      readFileSync(resolve(process.cwd(), "public/downloads/gorules/lora_status_mapping.json"), "utf8"),
    );
    for (const sample of LORA_SAMPLES) {
      const built = deriveFromLoraEvent(sample.event);
      const raw = await evaluateJdm(jdm, built.input);
      expect(raw, sample.id).toBeTruthy();
    }
  });
});
