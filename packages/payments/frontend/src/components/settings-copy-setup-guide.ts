/**
 * The walkthrough's words, part of `PaymentsSettingsCopy` (FUT-760) — kept in
 * a module of their own for the size gate and re-exported by `settings-copy`,
 * which is where hosts import them from.
 */

/** The walkthrough's own controls — the confirmation only an owner can give. */
export interface SetupGuideCopy {
  /**
   * The fallback confirm label, for a guide whose section declares none.
   *
   * It names another vendor's product ("Checkout Integrado"), which is why a
   * section that can say something truer declares `confirmLabel` itself.
   */
  defaultConfirmLabel: string;
  /** How a confirmed section reads once it has collapsed. */
  confirmedByYou: string;
  /** Reopen a section the owner already confirmed. */
  reviewAction: string;
  /**
   * The sentence beside the confirm button. It exists because the owner is
   * vouching for work done in the PROVIDER's dashboard, not here — a bare
   * button gives them nothing to weigh that against.
   */
  confirmPrompt: string;
  /**
   * A walkthrough read that failed after one had answered (FUT-6180): the
   * next step is unknown, so the screen says so instead of showing an old one.
   */
  guideUnavailable: string;
  /** The button beside it that reads the walkthrough again. */
  retryGuide: string;
  /**
   * The copy-to-clipboard button beside a reference value, and what it says
   * for the two seconds after a successful copy.
   */
  copyValue(fieldLabel: string): string;
  copied: string;
}
