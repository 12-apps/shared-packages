import type { OutboundContent } from "./types";

/** A CTA-URL message as its own type. */
export type CtaUrlContent = Extract<OutboundContent, { kind: "CTA_URL" }>;

/**
 * WhatsApp's limits on a `cta_url` interactive message: the body text, and the
 * button's label. The URL has no length limit of its own but must be https.
 */
export const CTA_URL_LIMITS = Object.freeze({ text: 1024, buttonLabel: 20 });

/** Why a CTA-URL message cannot be sent, or `null` when it can. */
export type CtaUrlProblem = "TEXT_EMPTY" | "TEXT_TOO_LONG" | "LABEL_EMPTY" | "LABEL_TOO_LONG" | "URL_NOT_HTTPS";

/** Characters as a person counts them: an emoji or an accented letter is one. */
function charCount(value: string): number {
  return [...value].length;
}

function isHttpsUrl(value: string): boolean {
  if (/\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/** The first rule a CTA-URL message breaks, or `null` when every limit holds. */
export function ctaUrlProblem(content: CtaUrlContent): CtaUrlProblem | null {
  if (content.text.trim().length === 0) return "TEXT_EMPTY";
  if (charCount(content.text) > CTA_URL_LIMITS.text) return "TEXT_TOO_LONG";
  if (content.buttonLabel.trim().length === 0) return "LABEL_EMPTY";
  if (charCount(content.buttonLabel) > CTA_URL_LIMITS.buttonLabel) return "LABEL_TOO_LONG";
  if (!isHttpsUrl(content.url)) return "URL_NOT_HTTPS";
  return null;
}

/** Narrow any outbound content to a CTA-URL message. */
export function isCtaUrlContent(content: OutboundContent): content is CtaUrlContent {
  return content.kind === "CTA_URL";
}

/**
 * The text a channel with no URL button sends instead: the body, then the URL
 * on its own line. The URL is never dropped.
 */
export function ctaUrlFallbackText(content: CtaUrlContent): string {
  return `${content.text}\n${content.url}`;
}
