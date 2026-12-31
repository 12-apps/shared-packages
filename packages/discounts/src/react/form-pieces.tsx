"use client";

import { useId, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent } from "react";

import { Button } from "@12-apps/ui/form/Button";
import { FormControl, FormLabel } from "@12-apps/ui/form/Form";
import { Input } from "@12-apps/ui/form/Input";
import { RadioGroup } from "@12-apps/ui/form/RadioGroup";
import { Box } from "@12-apps/ui/mui/Box";
import { Link } from "@12-apps/ui/mui/Link";
import { List } from "@12-apps/ui/mui/List";
import { ListItemButton } from "@12-apps/ui/mui/ListItemButton";
import { alpha, darken, type SxProps, type Theme } from "@12-apps/ui/mui/styles";
import { Text } from "@12-apps/ui/typography/Text";

import type { DayInputProps, FieldGridProps, IssuesPanelProps, LabelledRadiosProps, StatusStripProps, TextActionProps } from "./form-pieces.types";

/**
 * A browser's half of the form's pieces (`form-pieces.types`; a device's is
 * `form-pieces.native.tsx`): what `@12-apps/ui`'s neutral props cannot draw to
 * the pixel yet, kept as it was drawn, so the web does not move.
 */

/** The warning ink the state pill uses on its own tint: warning.dark, 20% darker (light); warning.light (dark). */
function warningInk(theme: Theme): string {
  const { warning, mode } = theme.palette;
  return mode === "dark" ? warning.light : darken(warning.dark, 0.2);
}

/** The pendências' list, a warning band: each entry opens its step at the field. */
export function IssuesPanel({ id, copy, issues, onIssue }: IssuesPanelProps): JSX.Element {
  return (
    <Box
      id={id}
      role="region"
      aria-label={copy.steps.chrome.issuesRegion}
      data-testid="discount-issues-panel"
      sx={{ bgcolor: (theme) => alpha(theme.palette.warning.main, 0.1), borderRadius: 1, px: 1, py: 0.5 }}
    >
      <List disablePadding>
        {issues.map((issue, index) => (
          <ListItemButton
            key={`${issue.key}-${index}`}
            onClick={() => onIssue(issue)}
            data-testid={`discount-issue-${index}`}
            sx={{ gap: 1, minHeight: (theme) => theme.spacing(5), px: 0.5, borderRadius: 0.5 }}
          >
            {/* Warning ink as the state pill draws it on the same tint: the dark
                step, darkened, since warning.dark alone is too light there (FUT-4464). */}
            <Box component="span" sx={{ color: warningInk, fontWeight: 600 }}>
              {issue.where}
            </Box>
            <Text as="span">{issue.text}</Text>
          </ListItemButton>
        ))}
      </List>
      <Box sx={{ px: 0.5, pb: 0.5 }}>
        <Text variant="caption">{copy.steps.chrome.issuesFoot}</Text>
      </Box>
    </Box>
  );
}

/** Toolbar keyboard model: one Tab stop, then ←/→, Home, End (the product editor's strip). */
export function StatusStrip({ copy, chips, onChip, carry }: StatusStripProps): JSX.Element {
  const [chosen, setActive] = useState(0);
  // The chip count changes with the kind (a combo has no first-purchase chip):
  // clamped, so the toolbar always keeps exactly one Tab stop.
  const active = Math.min(chosen, chips.length - 1);
  const bar = useRef<HTMLDivElement>(null);
  const tabStop = useRef(active);
  tabStop.current = active;
  // The chrome draws the strip in its row or under it, and a strip that changes
  // place is drawn anew: the one taken away leaves its chip, and whether that
  // chip had the keyboard, and the one drawn takes both up.
  useLayoutEffect(() => {
    const strip = bar.current;
    const left = carry?.current;
    if (left) {
      setActive(left.active);
      if (left.focused) strip?.querySelectorAll<HTMLElement>("button")[left.active]?.focus({ preventScroll: true });
    }
    return () => {
      if (carry) carry.current = { active: tabStop.current, focused: strip?.contains(document.activeElement) ?? false };
    };
  }, [carry]);
  const move = (event: KeyboardEvent<HTMLDivElement>): void => {
    const last = chips.length - 1;
    const keys: Record<string, number> = { ArrowRight: Math.min(last, active + 1), ArrowLeft: Math.max(0, active - 1), Home: 0, End: last };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    bar.current?.querySelectorAll<HTMLElement>("button")[next]?.focus();
  };
  return (
    <Box
      ref={bar}
      role="toolbar"
      aria-label={copy.steps.chrome.strip}
      onKeyDown={move}
      data-testid="discount-status-strip"
      sx={{ display: "flex", gap: 1, overflowX: "auto", flexWrap: "nowrap", py: 0.5 }}
    >
      {chips.map((chip, index) => (
        <Box
          key={chip.id}
          sx={{
            flexShrink: 0,
            // The mock's neutral pills: ink and a hairline, warning only for "Pausado".
            "& > button": chip.warn
              ? { whiteSpace: "nowrap", borderRadius: 999 }
              : { whiteSpace: "nowrap", borderRadius: 999, color: "text.primary", borderColor: "divider" },
          }}
        >
          <Button
            variant="outline"
            size="sm"
            color={chip.warn ? "warning" : "neutral"}
            tabIndex={index === active ? 0 : -1}
            onFocus={() => setActive(index)}
            onClick={() => onChip(chip)}
            dataTestId={`discount-strip-${chip.id}`}
          >
            {chip.label}
          </Button>
        </Box>
      ))}
    </Box>
  );
}

/** A line of words that acts as a button: the chrome's "Ver tudo numa página". */
export function TextAction({ label, onPress, dataTestId }: TextActionProps): JSX.Element {
  return (
    <Link
      component="button"
      type="button"
      variant="body2"
      underline="hover"
      onClick={onPress}
      data-testid={dataTestId}
      sx={{ fontWeight: 600, minHeight: (theme) => theme.spacing(5), whiteSpace: "nowrap" }}
    >
      {label}
    </Link>
  );
}

/** One column on a phone's width, `columns` from the small breakpoint up. */
export function FieldGrid({ columns, children }: FieldGridProps): JSX.Element {
  return <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: columns === 2 ? "1fr 1fr" : "1fr 1fr 1fr" } }}>{children}</Box>;
}

/** The library's plain radio list, named by the field label over it. */
export function LabelledRadios({ label, name, value, options, onChange, dataTestId }: LabelledRadiosProps): JSX.Element {
  const labelId = useId();
  return (
    <FormControl>
      <Box id={labelId}>
        <FormLabel>{label}</FormLabel>
      </Box>
      <RadioGroup
        aria-labelledby={labelId}
        name={name}
        value={value}
        options={[...options]}
        onChange={(_event, next) => onChange(next)}
        dataTestId={dataTestId}
      />
    </FormControl>
  );
}

/**
 * A disabled box, drawn as one (review round 7): MUI's disabled fill and muted
 * edge, from the theme, so the two boxes read as dimmed like the grid beside
 * them rather than as empty fields waiting for a date. The outlined Input's own
 * edge (and its primary hover) would otherwise win over MUI's disabled one.
 */
const DISABLED_BOX: SxProps<Theme> = {
  "& .MuiOutlinedInput-root.Mui-disabled": { backgroundColor: "action.disabledBackground" },
  "& .MuiOutlinedInput-root.Mui-disabled fieldset, & .MuiOutlinedInput-root.Mui-disabled:hover fieldset": {
    borderColor: "action.disabled",
  },
};

/**
 * A box that HOLDS days it cannot change (review round 9): read-only, with the
 * locked fill and edge of a disabled one, but its value in the ordinary input
 * ink. MUI's disabled ink (`text.disabled`) put a stored date at 1.59:1, read
 * as a placeholder; the value is the one fact the box still states.
 */
const READ_ONLY_BOX: SxProps<Theme> = {
  "& .MuiOutlinedInput-root": { backgroundColor: "action.disabledBackground", cursor: "default" },
  "& .MuiOutlinedInput-root:not(.Mui-focused) fieldset, & .MuiOutlinedInput-root:not(.Mui-focused):hover fieldset": {
    borderColor: "action.disabled",
  },
  "& input": { color: "text.primary", WebkitTextFillColor: "currentColor", cursor: "default" },
};

/** The box's look: read-only holding days, disabled and empty, or live. */
const boxLook = (readOnly: boolean, disabled: boolean): SxProps<Theme> =>
  readOnly ? READ_ONLY_BOX : disabled ? DISABLED_BOX : {};

/** What the `<input>` itself carries beyond its value. */
function inputAttributes(testId: string, readOnly: boolean, describedBy: string | undefined) {
  return {
    inputMode: "numeric" as const,
    maxLength: 10,
    autoComplete: "off",
    "data-testid": testId,
    // On the <input> itself: the text field takes no root `readOnly`.
    ...(readOnly ? { readOnly: true } : {}),
    ...(describedBy === undefined ? {} : { "aria-describedby": describedBy }),
  };
}

/** The box a day is typed in. */
export function DayInput({ name, testId, placeholder, value, error, disabled, readOnly, describedBy, onLeave, onType }: DayInputProps): JSX.Element {
  return (
    <Box data-testid={`${testId}-box`} sx={boxLook(readOnly, disabled)}>
      <Input
        id={name}
        name={name}
        type="text"
        placeholder={placeholder}
        disabled={disabled && !readOnly}
        value={value}
        error={error}
        inputProps={inputAttributes(testId, readOnly, describedBy)}
        data-testid={testId}
        onBlur={onLeave}
        onChange={(event) => onType(event.target.value)}
      />
    </Box>
  );
}
