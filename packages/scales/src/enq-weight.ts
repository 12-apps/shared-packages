/** Read-only enquiry for Toledo Prix 3 Fit Prt3 and Filizola BP in demand mode. It does not send a price or tare command. */
export const ENQ_WEIGHT_REQUEST = 0x05;

export type EnqWeightFrame =
  | { readonly kind: "stable"; readonly displayedGrams: number }
  | { readonly kind: "moving" | "negative" | "overload" };

const START = 0x02;
const END = 0x03;

/** Read-only request for the extended net-weight and tare response in MF/Pluris-compatible mode. */
export const FILIZOLA_NET_TARE_REQUEST = [ENQ_WEIGHT_REQUEST, END] as const;

export type FilizolaNetTareFrame =
  | { readonly kind: "stable"; readonly netGrams: number; readonly tareGrams: number }
  | { readonly kind: "moving" | "negative" | "overload" };

function decodeDisplayedWeight(field: string): EnqWeightFrame | null {
  // BP-compatible protocols can replace the leading zero with a space or a minus sign.
  if (/^[\d ]\d{4}$/.test(field)) return { kind: "stable", displayedGrams: Number(field) };
  if (/^-\d{4}$/.test(field)) return { kind: "negative" };
  switch (field) {
    case "IIIII": return { kind: "moving" };
    case "NNNNN": return { kind: "negative" };
    case "SSSSS": return { kind: "overload" };
    default: return null;
  }
}

function decodeNetTare(field: string): FilizolaNetTareFrame | null {
  switch (field) {
    case "IIIIII": return { kind: "moving" };
    case "NNNNNN": return { kind: "negative" };
    case "SSSSSS": return { kind: "overload" };
  }
  const match = /^([ -])([\d ]\d)\.(\d{3}) ([\d ]\d)\.(\d{3})$/.exec(field);
  if (!match) return null;
  const [, sign, netKg, netGrams, tareKg, tareGrams] = match;
  if (sign === "-") return { kind: "negative" };
  return {
    kind: "stable",
    netGrams: Number(netKg) * 1000 + Number(netGrams),
    tareGrams: Number(tareKg) * 1000 + Number(tareGrams),
  };
}

function createEnqFrameParser<Frame>(maxWidth: number, decode: (field: string) => Frame | null) {
  let field: string | null = null;
  return {
    push(bytes: Uint8Array): Frame[] {
      const frames: Frame[] = [];
      for (const byte of bytes) {
        if (byte === START) {
          field = "";
        } else if (field !== null && byte === END) {
          const frame = decode(field);
          if (frame !== null) frames.push(frame);
          field = null;
        } else if (field !== null) {
          field = field.length < maxWidth ? field + String.fromCharCode(byte) : null;
        }
      }
      return frames;
    },
  };
}

/** The frame carries the displayed weight and omits the tare and its active flag. */
export function createEnqWeightParser() {
  return createEnqFrameParser(5, decodeDisplayedWeight);
}

/** Decode only complete extended frames that report both net weight and tare. */
export function createFilizolaNetTareParser() {
  return createEnqFrameParser(14, decodeNetTare);
}
