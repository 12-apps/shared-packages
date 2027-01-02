import type { JSX } from "react";

import { Button } from "@12-apps/ui/form/Button";
import { FormControl, FormLabel } from "@12-apps/ui/form/Form";
import { Input } from "@12-apps/ui/form/Input";
import { RadioGroup } from "@12-apps/ui/form/RadioGroup";
import { Box } from "@12-apps/ui/layout/Box";
import { BoxButton } from "@12-apps/ui/layout/BoxButton";
import { Stack } from "@12-apps/ui/layout/Stack";
import { Text } from "@12-apps/ui/typography/Text";

import type { DayInputProps, FieldGridProps, IssuesPanelProps, LabelledRadiosProps, StatusStripProps, TextActionProps } from "./form-pieces.types";

/**
 * A device's half of the form's pieces (`form-pieces.types`; a browser's is
 * `form-pieces.tsx`), drawn with `@12-apps/ui`'s neutral components alone.
 *
 * What differs from the browser, on purpose: a device has no pointer and no
 * Tab key, so the status strip is a wrapping row of chips with no arrow-key
 * model and no sideways scroll; fields sit one under the other at every
 * width; and a day that cannot change is the library's own disabled or
 * read-only field, in the library's looks.
 */

/** The pendências' list, a warning band: each entry opens its step at the field. */
export function IssuesPanel({ copy, issues, onIssue }: IssuesPanelProps): JSX.Element {
  return (
    <Box aria-label={copy.steps.chrome.issuesRegion} dataTestId="discount-issues-panel" tint={{ color: "warning", alpha: 0.1 }} radius="1x" px={1} py={0.5}>
      {issues.map((issue, index) => (
        <BoxButton
          key={`${issue.key}-${index}`}
          onClick={() => onIssue(issue)}
          dataTestId={`discount-issue-${index}`}
          direction="row"
          wrap
          align="center"
          gap={1}
          minHeight={40}
          px={0.5}
        >
          <Text as="span" weight="semibold" color="warning" ink="onTint">
            {issue.where}
          </Text>
          <Text as="span">{issue.text}</Text>
        </BoxButton>
      ))}
      <Box px={0.5} pb={0.5}>
        <Text variant="caption">{copy.steps.chrome.issuesFoot}</Text>
      </Box>
    </Box>
  );
}

/** The rule chips of an existing discount; warning only for "Pausado". */
export function StatusStrip({ copy, chips, onChip }: StatusStripProps): JSX.Element {
  return (
    <Box aria-label={copy.steps.chrome.strip} dataTestId="discount-status-strip" direction="row" wrap gap={1} py={0.5}>
      {chips.map((chip) => (
        <Button
          key={chip.id}
          variant="outline"
          size="sm"
          shape="pill"
          noWrap
          color={chip.warn ? "warning" : "neutral"}
          onClick={() => onChip(chip)}
          dataTestId={`discount-strip-${chip.id}`}
        >
          {chip.label}
        </Button>
      ))}
    </Box>
  );
}

/**
 * A line of words that acts as a button: the chrome's "Ver tudo numa página".
 * On a device a button keeps its own width in a row, so the box is what shrinks
 * to the screen and gives a large font's label a width to break at.
 */
export function TextAction({ label, onPress, dataTestId }: TextActionProps): JSX.Element {
  return (
    <Box shrink={1} minWidth={0}>
      <Button variant="text" size="sm" wrapLabel onClick={onPress} dataTestId={dataTestId}>
        {label}
      </Button>
    </Box>
  );
}

/** One under the other: a device's form is one column. */
export function FieldGrid({ children }: FieldGridProps): JSX.Element {
  return <Stack gap={2}>{children}</Stack>;
}

/** The library's plain radio list under the label that names it. */
export function LabelledRadios({ label, value, options, onChange, dataTestId }: LabelledRadiosProps): JSX.Element {
  return (
    <FormControl>
      <FormLabel>{label}</FormLabel>
      <RadioGroup value={value} options={[...options]} onChange={(_event, next) => onChange(next)} dataTestId={dataTestId} />
    </FormControl>
  );
}

/** The box a day is typed in: the numeric keypad, ten characters. */
export function DayInput({ testId, placeholder, value, error, disabled, readOnly, onLeave, onType }: DayInputProps): JSX.Element {
  return (
    <Box dataTestId={`${testId}-box`}>
      <Input
        type="number"
        placeholder={placeholder}
        disabled={disabled && !readOnly}
        readOnly={readOnly}
        value={value}
        error={error}
        maxLength={10}
        dataTestId={testId}
        onBlur={onLeave}
        onChange={(event) => onType(event.target.value)}
      />
    </Box>
  );
}
