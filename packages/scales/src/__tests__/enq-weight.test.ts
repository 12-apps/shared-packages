import { describe, expect, it } from "vitest";

import {
  createEnqWeightParser,
  createFilizolaNetTareParser,
  ENQ_WEIGHT_REQUEST,
  FILIZOLA_NET_TARE_REQUEST,
} from "../enq-weight.js";

const bytes = (value: string) => Uint8Array.from(value, (character) => character.charCodeAt(0));
const frame = (value: string) => "\x02" + value + "\x03";

describe("Toledo Prt3 and Filizola BP serial frames", () => {
  it("parses displayed grams from fragmented and adjacent frames", () => {
    const parser = createEnqWeightParser();
    expect(ENQ_WEIGHT_REQUEST).toBe(0x05);
    expect(parser.push(bytes("\x0200"))).toEqual([]);
    expect(parser.push(bytes("702\x03" + frame("00000") + frame("14385")))).toEqual([
      { kind: "stable", displayedGrams: 702 },
      { kind: "stable", displayedGrams: 0 },
      { kind: "stable", displayedGrams: 14385 },
    ]);
  });

  it("reports instrument states without treating them as zero", () => {
    const parser = createEnqWeightParser();
    expect(parser.push(bytes(frame("IIIII") + frame("NNNNN") + frame("SSSSS")))).toEqual([
      { kind: "moving" }, { kind: "negative" }, { kind: "overload" },
    ]);
  });

  it("handles the documented space and minus sign in the first digit", () => {
    const parser = createEnqWeightParser();
    expect(parser.push(bytes(frame(" 0702") + frame(" 0000") + frame("-0005")))).toEqual([
      { kind: "stable", displayedGrams: 702 },
      { kind: "stable", displayedGrams: 0 },
      { kind: "negative" },
    ]);
  });

  it("rejects malformed frames and resynchronizes on the next frame start", () => {
    const parser = createEnqWeightParser();
    expect(parser.push(bytes("noise" + frame("123456") + frame("1234X") + frame("  702") + "\x0212"))).toEqual([]);
    expect(parser.push(bytes(frame("00420")))).toEqual([{ kind: "stable", displayedGrams: 420 }]);
  });
});

describe("Filizola MF and Pluris extended net-weight and tare frames", () => {
  it("decodes net weight and tare as integer grams across chunks", () => {
    const parser = createFilizolaNetTareParser();
    expect(FILIZOLA_NET_TARE_REQUEST).toEqual([0x05, 0x03]);
    expect(parser.push(bytes("\x02  0.70"))).toEqual([]);
    expect(parser.push(bytes("2  0.360\x03" + frame(" 12.385 00.000")))).toEqual([
      { kind: "stable", netGrams: 702, tareGrams: 360 },
      { kind: "stable", netGrams: 12_385, tareGrams: 0 },
    ]);
  });

  it("reports unstable, negative and overloaded states without weights", () => {
    const parser = createFilizolaNetTareParser();
    expect(parser.push(bytes(frame("IIIIII") + frame("NNNNNN") + frame("SSSSSS") + frame("- 0.005  0.360")))).toEqual([
      { kind: "moving" }, { kind: "negative" }, { kind: "overload" }, { kind: "negative" },
    ]);
  });

  it("ignores readings with missing or malformed tare and recovers on the next frame", () => {
    const parser = createFilizolaNetTareParser();
    const invalid = frame("  0.702") + frame("  0.702 -0.360") + frame("  0.702  0.3600");
    expect(parser.push(bytes(invalid + "\x02  0."))).toEqual([]);
    expect(parser.push(bytes(frame("  0.000  0.360")))).toEqual([{ kind: "stable", netGrams: 0, tareGrams: 360 }]);
  });
});
