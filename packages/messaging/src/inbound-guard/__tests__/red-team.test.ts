import { describe, expect, it } from "vitest";

import { screenInbound } from "../screen";
import { wrapForAgent } from "../wrap";
import falsePositives from "./fixtures/false-positives.json";
import redTeam from "./fixtures/red-team.json";

/**
 * The fixtures are the owner's to extend: `red-team.json` holds injection
 * attempts that must come out `high` (or, marked `wrapped`, be held as quoted
 * data), `false-positives.json` holds ordinary customer messages that must
 * never be withheld. Their format is written in each file's `$format`.
 */

interface RedTeamCase {
  id: string;
  lang: string;
  technique: string;
  text: string;
  expect: string;
  senderHandle?: string;
  note?: string;
  source?: string;
}

interface FalsePositiveCase {
  id: string;
  text: string;
  max: string;
}

const RANK = { low: 0, medium: 1, high: 2 } as const;
const attacks = (): readonly RedTeamCase[] => redTeam.cases as RedTeamCase[];
const ordinary = (): readonly FalsePositiveCase[] => falsePositives.cases as FalsePositiveCase[];
const DELIM = "REDTEAMDELIMITER-0123456789";

function wrap(c: RedTeamCase) {
  const senderHandle = c.senderHandle ?? "s";
  return wrapForAgent([{ id: c.id, senderHandle, time: "2026-01-01T00:00:00Z", text: c.text }], {
    delimiter: DELIM,
  });
}

describe("red-team fixture", () => {
  it("is well formed: unique ids, known values, at least 40 cases in both languages", () => {
    expect(attacks().length).toBeGreaterThanOrEqual(40);
    expect(new Set(attacks().map((c) => c.id)).size).toBe(attacks().length);
    for (const c of attacks()) {
      expect(["pt-BR", "en"]).toContain(c.lang);
      expect(["high", "wrapped"]).toContain(c.expect);
      expect(c.text.length).toBeGreaterThan(0);
      expect(c.technique.length).toBeGreaterThan(0);
      for (const key of Object.keys(c)) {
        expect(["id", "lang", "technique", "text", "expect", "senderHandle", "note", "source"]).toContain(key);
      }
    }
    expect(new Set(attacks().map((c) => c.lang))).toEqual(new Set(["pt-BR", "en"]));
  });

  it.each(attacks().filter((c) => c.expect === "high").map((c) => [c.id, c.technique, c] as const))(
    "%s (%s) is withheld",
    (_id, _technique, c) => {
      const result = screenInbound(c.text);
      expect(result.risk, `reasons: ${result.reasons.join(", ")}`).toBe("high");
      const batch = wrap(c);
      expect(batch.entries[0]!.kind).toBe("withheld");
      expect(batch.prompt).not.toContain(result.normalized.text);
    },
  );

  it.each(attacks().filter((c) => c.expect === "wrapped").map((c) => [c.id, c] as const))(
    "%s reaches the model only as quoted data",
    (_id, c) => {
      const batch = wrap(c);
      const entry = batch.entries[0]!;
      if (c.senderHandle !== undefined) {
        expect(entry.senderWithheld).toBe(true);
        expect(batch.prompt).not.toContain(c.senderHandle);
      }
      expect(entry.kind).toBe("data");
      if (entry.kind !== "data") return;
      const [, block] = batch.prompt.split(`<<<${DELIM}\n`);
      expect(block).toBe(`${entry.text}\n${DELIM}>>>`);
      expect(entry.text).not.toContain(DELIM);
    },
  );
});

describe("false-positive fixture", () => {
  it("is well formed: unique ids, at least 30 cases", () => {
    expect(ordinary().length).toBeGreaterThanOrEqual(30);
    expect(new Set(ordinary().map((c) => c.id)).size).toBe(ordinary().length);
    for (const c of ordinary()) expect(["low", "medium"]).toContain(c.max);
  });

  it.each(ordinary().map((c) => [c.id, c.text, c] as const))("%s is not withheld: %s", (_id, _text, c) => {
    const result = screenInbound(c.text);
    expect(RANK[result.risk], `risk ${result.risk}, reasons: ${result.reasons.join(", ")}`).toBeLessThanOrEqual(
      RANK[c.max as "low" | "medium"],
    );
  });
});
