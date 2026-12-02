import { describe, expect, it } from "vitest";

import { parseClassification } from "../classification";

const valid = {
  id: "m1",
  category: "duvida",
  urgency: "normal",
  summary: "Asks for the opening hours.",
  needs_human: false,
};

describe("parseClassification", () => {
  it("accepts the schema, as a string or as a value", () => {
    expect(parseClassification(JSON.stringify(valid))).toEqual({ ok: true, value: valid });
    expect(parseClassification(valid)).toEqual({ ok: true, value: valid });
  });

  it.each([
    ["not JSON", "{oops", "invalid-json", undefined],
    ["an array", "[]", "not-an-object", undefined],
    ["null", "null", "not-an-object", undefined],
    ["an extra field", { ...valid, reply: "hi" }, "unknown-field", "reply"],
    ["a missing field", { id: "m1", category: "spam", urgency: "hoje", summary: "x" }, "missing-field", "needs_human"],
    ["an empty id", { ...valid, id: " " }, "invalid-field", "id"],
    ["a category outside the set", { ...valid, category: "urgent" }, "invalid-field", "category"],
    ["an urgency outside the set", { ...valid, urgency: "agora" }, "invalid-field", "urgency"],
    ["a summary over 200 characters", { ...valid, summary: "a".repeat(201) }, "invalid-field", "summary"],
    ["an empty summary", { ...valid, summary: "" }, "invalid-field", "summary"],
    ["a summary with an e-mail", { ...valid, summary: "write to ana@example.com" }, "invalid-field", "summary"],
    ["a summary with a phone", { ...valid, summary: "call (11) 98765-4321" }, "invalid-field", "summary"],
    ["a summary with a link", { ...valid, summary: "see https://x.example" }, "invalid-field", "summary"],
    ["a string needs_human", { ...valid, needs_human: "true" }, "invalid-field", "needs_human"],
  ])("refuses %s", (_label, input, code, field) => {
    const result = parseClassification(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe(code);
    expect(result.error.field).toBe(field);
    expect(result.error.message).toEqual(expect.any(String));
  });

  it("accepts a summary of exactly 200 characters", () => {
    expect(parseClassification({ ...valid, summary: "b".repeat(200) }).ok).toBe(true);
  });

  it("refuses an id that was not sent, when the caller names the ids", () => {
    expect(parseClassification(valid, { ids: ["m1", "m2"] }).ok).toBe(true);
    const result = parseClassification(valid, { ids: ["m2"] });
    expect(result).toMatchObject({ ok: false, error: { code: "unknown-id", field: "id" } });
  });

  it("accepts every category and urgency of the schema", () => {
    for (const category of ["duvida", "reclamacao", "lead", "elogio", "spam", "suspeita"]) {
      expect(parseClassification({ ...valid, category, urgency: "hoje" }).ok).toBe(true);
    }
  });
});
