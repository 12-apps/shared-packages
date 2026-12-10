import { describe, expect, it } from "vitest";

import { CTA_URL_LIMITS, ctaUrlFallbackText, ctaUrlProblem, isCtaUrlContent, type CtaUrlContent } from "../core/cta-url";
import type { OutboundContent } from "../core/types";
import { messageBody } from "../whatsapp/graph";

/**
 * A CTA-URL message: ONE button that opens an https URL under a text. The
 * limits are WhatsApp's (`cta_url`): a 20-character label, a 1024-character
 * body. Every channel without the button sends the text and the URL.
 */

const TRACK: CtaUrlContent = {
  kind: "CTA_URL",
  text: "Olá! Seu pedido nº 42 está em preparo.",
  buttonLabel: "Acompanhar pedido",
  url: "https://loja.example.test/acompanhar/abc",
};

describe("the CTA-URL limits", () => {
  it("accepts a label of exactly 20 characters, a body of exactly 1024, and an https URL with a query", () => {
    expect(ctaUrlProblem(TRACK)).toBeNull();
    expect(ctaUrlProblem({ ...TRACK, buttonLabel: "x".repeat(CTA_URL_LIMITS.buttonLabel) })).toBeNull();
    expect(ctaUrlProblem({ ...TRACK, text: "x".repeat(CTA_URL_LIMITS.text) })).toBeNull();
    expect(ctaUrlProblem({ ...TRACK, url: "https://loja.example.test/pagar?id=7&t=a%20b" })).toBeNull();
  });

  it("counts a label's characters as a person does: accents and an emoji are one each", () => {
    expect(ctaUrlProblem({ ...TRACK, buttonLabel: "Avaliação do pedido🍕" })).toBeNull();
    expect([..."Avaliação do pedido🍕"]).toHaveLength(20);
  });

  it("refuses a label over 20 characters, and an empty or blank one", () => {
    expect(ctaUrlProblem({ ...TRACK, buttonLabel: "x".repeat(CTA_URL_LIMITS.buttonLabel + 1) })).toBe("LABEL_TOO_LONG");
    expect(ctaUrlProblem({ ...TRACK, buttonLabel: "" })).toBe("LABEL_EMPTY");
    expect(ctaUrlProblem({ ...TRACK, buttonLabel: "   " })).toBe("LABEL_EMPTY");
  });

  it("refuses a body over 1024 characters, and an empty or blank one", () => {
    expect(ctaUrlProblem({ ...TRACK, text: "x".repeat(CTA_URL_LIMITS.text + 1) })).toBe("TEXT_TOO_LONG");
    expect(ctaUrlProblem({ ...TRACK, text: "" })).toBe("TEXT_EMPTY");
    expect(ctaUrlProblem({ ...TRACK, text: " \n " })).toBe("TEXT_EMPTY");
  });

  it("refuses every URL that is not https", () => {
    for (const url of [
      "http://loja.example.test/acompanhar",
      "loja.example.test/acompanhar",
      "/acompanhar/abc",
      "javascript:alert(1)",
      "ftp://loja.example.test/x",
      "https://",
      "https://loja.example.test/a b",
      "",
    ]) {
      expect(ctaUrlProblem({ ...TRACK, url }), url).toBe("URL_NOT_HTTPS");
    }
  });

  it("narrows only a CTA-URL message", () => {
    const contents: OutboundContent[] = [
      TRACK,
      { kind: "TEXT", text: "Olá" },
      { kind: "BUTTONS", text: "Confirma?", buttons: [{ id: "yes", title: "Sim" }] },
      { kind: "LIST", text: "Escolha", buttonLabel: "Ver", sections: [{ rows: [{ id: "a", title: "A" }] }] },
    ];
    expect(contents.map(isCtaUrlContent)).toEqual([true, false, false, false]);
  });
});

describe("the Cloud API payload", () => {
  it("sends an interactive cta_url with the body, the label as display_text, and the URL", () => {
    expect(messageBody("5511900000000", TRACK)).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "5511900000000",
      type: "interactive",
      interactive: {
        type: "cta_url",
        body: { text: TRACK.text },
        action: { name: "cta_url", parameters: { display_text: "Acompanhar pedido", url: TRACK.url } },
      },
    });
  });
});

describe("the fallback for a channel with no URL button", () => {
  it("keeps the body and puts the URL on its own line under it", () => {
    expect(ctaUrlFallbackText(TRACK)).toBe(`${TRACK.text}\n${TRACK.url}`);
    expect(ctaUrlFallbackText(TRACK).split("\n").at(-1)).toBe(TRACK.url);
  });
});
