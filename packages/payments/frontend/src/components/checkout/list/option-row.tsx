import { Box, Radio, type SxProps } from "@mui/material";
import { alpha, lighten, type Theme } from "@mui/material/styles";
import { useEffect, useLayoutEffect, useRef, type JSX, type ReactNode, type RefObject } from "react";

import { useCheckoutComponents } from "../ui";
import { tintOf } from "../../../tint-of";

import { browserSettleDeps, keepClearOfBar, markOpenedByBuyer, revealRow } from "./reveal-row";

/**
 * One row of the one list (FUT-3591): a radio, its label and hint, and — while
 * chosen — what opens inside it.
 *
 * Chosen, the row takes a tint of the primary colour and a thin primary
 * border; otherwise it is the surface with a neutral one (the prototype's
 * `.opt` / `.opt.on`). What opens inside starts at the row's own padding,
 * under the radio, never indented past it (the owner's "remove this gap").
 *
 * The radio is MUI's own: the slot contract's `RadioGroup` lays out a group of
 * label-only options and has no room for content opened inside one, and MUI
 * is already this package's peer. Every row shares one `name`, so the online
 * and the door options are ONE group to the keyboard and to a screen reader.
 */
const chosenTint = (theme: Theme): string => alpha(tintOf(theme.palette.primary), theme.palette.action.selectedOpacity);

/**
 * The fields opened inside a chosen row stand on the surface, not on its tint
 * (the prototype's `.inp`, `background: var(--surface)`). The floating label
 * keeps no fill of its own: a filled label would stand above the outline as a
 * tab of surface on the tint.
 */
const FIELDS_ON_SURFACE = {
  "& .MuiOutlinedInput-root": { bgcolor: "background.paper" },
  // A field's complaint stays on the tint, under the field: at night the error
  // role's lighter tone (MUI dark #f44336 is 4.05:1 on the 16% tint).
  "& .MuiFormHelperText-root.Mui-error": {
    color: (t: Theme) => (t.palette.mode === "dark" ? t.palette.error.light : t.palette.error.main),
  },
} as const;

/** The small radio (20px) centred on the title's 24px line. */
const RADIO_ON_TITLE = 0.25;

/**
 * The pill's fill: the theme's soft warning signal when it carries one
 * (`uiSoftSignal.warning`), else a light tint of the warning tone; at night a
 * translucent warning.light.
 */
export function tagFill(t: Theme): string {
  if (t.palette.mode === "dark") return alpha(t.palette.warning.light, 0.24);
  return (t as { uiSoftSignal?: { warning?: string } }).uiSoftSignal?.warning ?? lighten(t.palette.warning.light, 0.85);
}

/** The host's short pill under a row's hint ("Chama o garçom"): a warning tone, on the row's own surface. */
function RowTag({ children }: { children: string }): JSX.Element {
  return (
    <Box
      component="span"
      sx={{
        typography: "caption",
        lineHeight: 1.25,
        fontStyle: "italic",
        letterSpacing: 0,
        alignSelf: "flex-start",
        mt: 0.75,
        px: 1.25,
        py: 0.25,
        borderRadius: 999,
        bgcolor: tagFill,
        color: (t: Theme) => (t.palette.mode === "dark" ? t.palette.warning.light : t.palette.warning.dark),
      }}
    >
      {children}
    </Box>
  );
}

/** The row's label and its muted hint, beside the radio. */
function RowWords({ label, hint, tag }: { label: string; hint?: string; tag?: string }): JSX.Element {
  const { Text } = useCheckoutComponents();
  return (
    <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
      <Text variant="body" size="md" as="span">
        {label}
      </Text>
      {hint ? (
        <Text variant="body" size="sm" color="secondary" as="span">
          {hint}
        </Text>
      ) : null}
      {tag ? <RowTag>{tag}</RowTag> : null}
    </Box>
  );
}

/** What a row costs, as the host priced it (FUT-4416): the amount, and the line under it. */
interface RowAmountText {
  text: string;
  note: string | null;
}

/**
 * The least a priced row's label, and its hint, keep beside the amount and its
 * line before those wrap under them — wide enough for one word of a label
 * ("Maquininha") at the body size.
 */
const LABEL_BASIS = "6rem";
const HINT_BASIS = "8rem";

/** One line of a priced row: the words at the left, the figure at the right, the figure wrapping under when they do not fit. */
const PRICED_LINE = { display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 1.5 } as const;

/** A figure at the line's right: never shrunk, never wrapped, kept right when it wraps under the words. */
const FIGURE = { flex: "none", flexShrink: 0, ml: "auto", whiteSpace: "nowrap", textAlign: "right" } as const;

/**
 * A priced row's words and amount (E25, L22), as two lines: the label with
 * the amount at its right — bold, never shrunk or wrapped — and the hint with
 * the saving line at its right, as drawn. When a line is too narrow for both,
 * its figure wraps under the words, at the right, instead of squeezing them:
 * the label and the hint never stack one word a line (ADR 0074 U1), and
 * nothing is drawn over them, whatever the host's width.
 */
function PricedWords({ label, hint, tag, amount, testId }: { label: string; hint?: string; tag?: string; amount: RowAmountText; testId: string }): JSX.Element {
  const { Text } = useCheckoutComponents();
  return (
    <Box sx={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
      <Box sx={PRICED_LINE}>
        <Box sx={{ flex: `1 1 ${LABEL_BASIS}`, minWidth: 0 }}>
          <Text variant="body" size="md" as="span">
            {label}
          </Text>
        </Box>
        <Box data-testid={testId} sx={FIGURE}>
          <Text variant="body" size="md" weight="semibold" as="span">
            {amount.text}
          </Text>
        </Box>
      </Box>
      {hint || amount.note ? (
        <Box sx={PRICED_LINE}>
          {hint ? (
            <Box sx={{ flex: `1 1 ${HINT_BASIS}`, minWidth: 0 }}>
              <Text variant="body" size="sm" color="secondary" as="span">
                {hint}
              </Text>
            </Box>
          ) : null}
          {amount.note ? (
            <Box data-testid={`${testId}-note`} sx={FIGURE}>
              <Text variant="body" size="sm" color="secondary" as="span">
                {amount.note}
              </Text>
            </Box>
          ) : null}
        </Box>
      ) : null}
      {tag ? <RowTag>{tag}</RowTag> : null}
    </Box>
  );
}

/** What opens inside a row, its fields standing on the surface. */
function RowContent({ testId, children }: { testId: string; children: ReactNode }): JSX.Element {
  return (
    <Box data-testid={`${testId}-content`} sx={{ display: "flex", flexDirection: "column", gap: 1.25, pb: 1.5, ...FIELDS_ON_SURFACE }}>
      {children}
    </Box>
  );
}

/** The row's frame: tinted and outlined while chosen, dimmed while disabled. */
function rowFrameSx(chosen: boolean, disabled: boolean): SxProps<Theme> {
  return {
    border: "1px solid",
    borderColor: chosen ? "primary.main" : "divider",
    bgcolor: chosen ? chosenTint : "background.paper",
    borderRadius: 2.5,
    px: 1.5,
    opacity: disabled ? 0.6 : 1,
    // The keyboard's place in the group, drawn on the whole row (5.1 item 6)
    // — for the row's own radio only: a field opened inside draws its own
    // ring, and a second one around the row doubled it.
    "&:has(> label input[type='radio']:focus-visible)": { outline: (t) => `${t.spacing(0.25)} solid ${t.palette.primary.main}`, outlineOffset: (t) => t.spacing(0.25) },
  };
}

/**
 * Once the buyer chooses the row (its radio, the keyboard or the bar's nudge;
 * never a preselection), scroll it clear of the bar after the frame that opened it, and keep
 * it clear while the bar settles: the host's nudges and notes reach the bar a
 * render or more later, and each size the bar takes is measured again. The
 * focus in the bar is brought back after it only when the choice put it there
 * (the choice answers `true`, FUT-7620).
 */
function useRevealOnChoose(chosen: boolean, picked: unknown): { row: RefObject<HTMLDivElement | null>; press: (choose: () => unknown) => void } {
  const row = useRef<HTMLDivElement | null>(null);
  // The radio's press, and whether its choice put the buyer in a field: read in the frame after it.
  const pressed = useRef(false);
  const focusAsked = useRef(false);
  // In the commit that draws the choice, before any passive effect: a refusal
  // the choice moves into this row is drawn there and leaves the scroll to the
  // row (FUT-7610 R5). Keyed on the buyer's choice, so the bar's nudge and the
  // keyboard mark it as the radio does; a preselection never does.
  useLayoutEffect(() => {
    if (picked && row.current) markOpenedByBuyer(row.current);
  }, [picked]);
  useEffect(() => {
    const element = row.current;
    const view = element?.ownerDocument.defaultView;
    if (!chosen || !picked || !element || !view) return undefined;
    const fromPress = pressed.current;
    pressed.current = false;
    let stop: (() => void) | null = null;
    const frame = view.requestAnimationFrame(() => {
      const focus = fromPress && focusAsked.current;
      stop = keepClearOfBar(element, () => revealRow(element, { focusAsked: focus }), browserSettleDeps(view));
    });
    return () => {
      view.cancelAnimationFrame(frame);
      stop?.();
    };
  }, [chosen, picked]);
  return {
    row,
    press: (choose) => {
      pressed.current = true;
      focusAsked.current = false;
      focusAsked.current = choose() === true;
    },
  };
}

/** What a row of the list draws and answers. */
interface OptionRowProps {
  /** The group's name, shared by every row. */
  name: string;
  value: string;
  chosen: boolean;
  /**
   * The buyer's own choice while it is this row's (`ListState.chosenByBuyer`);
   * `null` for a preselected row. A new value is the buyer choosing it — by the
   * radio, the keyboard or the bar's nudge — and reveals the row (FUT-7620, FUT-7610 R5).
   */
  picked?: unknown;
  disabled?: boolean;
  label: string;
  hint?: string;
  /** A pill under the hint (`CheckoutDoorOption.tag`). */
  tag?: string;
  /**
   * The buyer chose the row. Answers `true` when the choice put the buyer in a
   * field of the bar — the row's own, as Pix puts them in the CPF — which the
   * row's reveal then brings back into view (FUT-7620); anything else, none.
   */
  onChoose: () => unknown;
  /**
   * The row was tapped while already chosen — a click a radio answers with no
   * change (FUT-3995). Never called for the choice itself, nor at load.
   */
  onChooseAgain?: () => void;
  testId: string;
  /** Render `children` while NOT chosen too (a door option's `showContentWhileIdle`). */
  open?: boolean;
  /** Rendered only while chosen, unless `open`. */
  children?: ReactNode;
  /** What the row costs, at its right (FUT-4416). Absent ⇒ no amount, as before. */
  amount?: RowAmountText | null;
}

export function OptionRow({
  name,
  value,
  chosen,
  picked,
  disabled = false,
  label,
  hint,
  tag,
  onChoose,
  onChooseAgain,
  testId,
  open = false,
  amount,
  children,
}: OptionRowProps): JSX.Element {
  const reveal = useRevealOnChoose(chosen, picked);
  return (
    <Box
      ref={reveal.row}
      data-testid={testId}
      data-chosen={chosen ? "true" : "false"}
      sx={rowFrameSx(chosen, disabled)}
    >
      <Box
        component="label"
        // The prototype's `.opt` padding, 12px above and below the label and its
        // hint (FUT-3685 review): a row with a hint is ~62px, and the hint never
        // touches — or is clipped by — the row's border. 48px is the floor, for
        // a row with no hint. The radio sits on the TITLE's line, not centred on
        // title and hint together — a wrapped hint no longer drags it down (FUT-3711).
        sx={{ display: "flex", alignItems: "flex-start", gap: 1.5, minHeight: (t) => t.spacing(6), py: 1.5, boxSizing: "border-box", cursor: disabled ? "default" : "pointer" }}
      >
        <Radio
          name={name}
          value={value}
          checked={chosen}
          disabled={disabled}
          onChange={() => reveal.press(onChoose)}
          onClick={chosen ? onChooseAgain : undefined}
          size="small"
          sx={{ p: 0, flex: "none", mt: RADIO_ON_TITLE }}
          inputProps={{ "data-testid": `${testId}-radio` } as Record<string, string>}
        />
        {/* A row the host did not price keeps today's words exactly. */}
        {amount ? <PricedWords label={label} hint={hint} tag={tag} amount={amount} testId={`${testId}-amount`} /> : <RowWords label={label} hint={hint} tag={tag} />}
      </Box>
      {/* Only a row with something to open draws the box for it — no empty band. */}
      {(chosen || open) && children ? <RowContent testId={testId}>{children}</RowContent> : null}
    </Box>
  );
}

/**
 * "PAGAR AGORA, PELO APP" / "PAGAR NA ENTREGA" — the theme's overline (small
 * capitals, its own tracking), bold and muted. `id` labels the group under it.
 */
export function GroupHeading({ id, children }: { id: string; children: string }): JSX.Element {
  return (
    <Box component="p" id={id} sx={{ m: 0, typography: "overline", lineHeight: 1.5, fontWeight: 700, color: "text.secondary" }}>
      {children}
    </Box>
  );
}
