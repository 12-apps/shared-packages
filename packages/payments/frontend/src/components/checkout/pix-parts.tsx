import { Box } from "@mui/material";
import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, type JSX, type ReactNode } from "react";

import { useCheckoutCopy } from "./copy-context";
import { PartBoundary } from "./list/lazy-body";

const QRCode = lazy(() => import("./pix-qr-code"));

/**
 * The pieces the PIX pane and its after-copy face share (the 2026-10-06 Pix
 * redesign): the container-query switch, the QR, bold spans in a sentence, and
 * the clipboard.
 */

/**
 * The pane switches from one column to two by its OWN width, never the
 * window's: the same checkout is mounted beside an order summary, alone in a
 * column and on a phone, and only the room it was given says whether two
 * columns fit. 680px is what the Pagamento step's payment column leaves it
 * beside the summary card (FUT-3525).
 */
export const PIX_WIDE = "@container pixpane (min-width: 680px)";

/** The container the {@link PIX_WIDE} query reads. */
export const PIX_CONTAINER = { containerType: "inline-size", containerName: "pixpane" } as const;

/**
 * A sentence with `**…**` spans drawn bold. The copy packs mark the words the
 * buyer looks for in their bank app ("Pix Copia e Cola"), so the emphasis is
 * chosen with the words, by whoever writes them.
 */
export function Emphasized({ text }: { text: string }): JSX.Element {
  const parts = text.split("**");
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? <b key={index}>{part}</b> : <Fragment key={index}>{part}</Fragment>,
      )}
    </>
  );
}

/** The QR, in its bordered box, at `size` px. */
export function PixQr({ payload, size, alt, testId }: { payload: string; size: number; alt: string; testId?: string }): JSX.Element {
  return (
    <PartBoundary fallback={null}>
      <Box
        data-testid={testId}
        role="img"
        aria-label={alt}
        sx={{ bgcolor: "background.paper", p: 1.75, borderRadius: 1.5, border: "1px solid", borderColor: "divider", lineHeight: 0 }}
      >
        <Suspense fallback={<svg aria-hidden="true" width={size} height={size} />}>
          <QRCode value={payload} size={size} />
        </Suspense>
      </Box>
    </PartBoundary>
  );
}

/**
 * Copy the payload, and say so for two seconds. `copy` resolves `true` only
 * when the clipboard took it: a failed write must not move the buyer on to a
 * screen that says "Código Pix copiado" (the code stays visible to select by
 * hand instead).
 */
export function useClipboardCopy(text: string): { copy: () => Promise<boolean>; justCopied: boolean } {
  const [justCopied, setJustCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = useCallback(async (): Promise<boolean> => {
    try {
      if (!navigator.clipboard) return false;
      await navigator.clipboard.writeText(text);
    } catch {
      return false;
    }
    setJustCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setJustCopied(false), 2000);
    return true;
  }, [text]);
  return { copy, justCopied };
}

/** A copy opened inside a tap whose text arrives later (FUT-3612) — see {@link deferredCopy}. */
export interface DeferredCopy {
  /** The text has arrived: write it. */
  resolve: (text: string) => void;
  /** There will be no text (the raise was refused): give the clipboard up. */
  fail: () => void;
  /** `true` once the clipboard holds the text; `false` when it refused or there was none. */
  done: Promise<boolean>;
}

/**
 * Open the clipboard NOW, inside the buyer's tap, for a text the server has
 * not answered yet. Safari lets a page write to the clipboard only inside the
 * gesture, so the write is started here with a promise of the text
 * (`ClipboardItem`); where that is missing or refused, the plain write is
 * tried once the text arrives — Chrome takes it from a focused page.
 */
export function deferredCopy(): DeferredCopy {
  let give: (text: string | null) => void = () => undefined;
  const text = new Promise<string | null>((resolve) => {
    give = resolve;
  });
  const plain = async (): Promise<boolean> => {
    const value = await text;
    if (value === null || !navigator.clipboard) return false;
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  };
  const Item = typeof window === "undefined" ? undefined : (window as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
  let done: Promise<boolean> = Promise.resolve(false);
  let opened = false;
  if (Item && navigator.clipboard && typeof navigator.clipboard.write === "function") {
    const blob = text.then((value) => {
      if (value === null) throw new Error("no text");
      return new Blob([value], { type: "text/plain" });
    });
    // An unanswered blob must not surface as an unhandled rejection.
    blob.catch(() => undefined);
    try {
      done = navigator.clipboard.write([new Item({ "text/plain": blob })]).then(
        () => true,
        async () => (await text) !== null && plain(),
      );
      opened = true;
    } catch {
      // A browser whose ClipboardItem takes no promise throws here, in the tap.
    }
  }
  if (!opened) done = plain();
  return { resolve: (value) => give(value), fail: () => give(null), done };
}

/**
 * A PIX's QR or code, veiled while the cart has changed under it (FUT-3535):
 * blurred past reading, out of reach of a pointer, a selection and a screen
 * reader, with "Atualize para gerar um novo Pix" over it. The step's warning
 * above says why and carries the control that brings a new code. One tree
 * shape either way, so lifting the veil redraws nothing.
 */
export function StaleVeil({ stale, children }: { stale: boolean; children: ReactNode }): JSX.Element {
  const words = useCheckoutCopy().screens.cartChanged.pixVeil;
  return (
    <Box sx={{ position: "relative", minWidth: 0 }} data-testid={stale ? "pix-stale-veil" : undefined}>
      <Box
        aria-hidden={stale || undefined}
        sx={stale ? { filter: "blur(6px)", opacity: 0.5, pointerEvents: "none", userSelect: "none" } : undefined}
      >
        {children}
      </Box>
      {stale ? (
        <Box
          sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", p: 1.5 }}
        >
          <Box
            component="p"
            // An opaque overlay over the blurred code (ADR 0121): it covers
            // what is under it on purpose, so the review probe reads it so.
            data-ui-overlay=""
            sx={{
              m: 0,
              px: 1.5,
              py: 0.75,
              borderRadius: 999,
              bgcolor: "background.paper",
              boxShadow: 1,
              color: "text.primary",
              fontSize: "0.8125rem",
              fontWeight: 600,
              textAlign: "center",
            }}
          >
            {words}
          </Box>
        </Box>
      ) : null}
    </Box>
  );
}
