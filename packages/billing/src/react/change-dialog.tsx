import { Dialog, DialogActions, DialogContent } from "@12-apps/ui/feedback/Dialog";
import { Button } from "@12-apps/ui/form/Button";
import { RadioGroup } from "@12-apps/ui/form/RadioGroup";
import { ToggleGroup } from "@12-apps/ui/form/ToggleGroup";
import { Box } from "@12-apps/ui/layout/Box";
import { Stack } from "@12-apps/ui/layout/Stack";
import { useCompact } from "@12-apps/ui/layout/useCompact";
import { Text } from "@12-apps/ui/typography/Text";
import { useState } from "react";

import type { PlanTarget } from "../next-charge";
import type { BillingInterval } from "../periods";
import type { PlanBillingWords, PlanOption, PlanSummary } from "./types";

/** Below this width the dialog rises from the bottom edge. */
const PHONE_WIDTH = 600;
const FREE_VALUE = "free";
const INTERVALS: readonly BillingInterval[] = ["YEAR", "MONTH"];

const valueOf = (option: PlanOption): string => (option.kind === "FREE" ? FREE_VALUE : `plan:${option.id}`);

interface ChangeDialogProps {
  plan: PlanSummary;
  options: readonly PlanOption[];
  words: PlanBillingWords["dialog"];
  pending: boolean;
  onConfirm(target: PlanTarget): void;
  onClose(): void;
}

function radioOptions(
  { plan, options, words }: Pick<ChangeDialogProps, "plan" | "options" | "words">,
  interval: BillingInterval,
) {
  return options.map((option) => {
    const value = valueOf(option);
    const shared = { value, label: option.name, dataTestId: `billing-option-${value}` };
    if (option.kind === "FREE") return { ...shared, description: option.priceLine };
    const current = option.id === plan.id && interval === plan.interval;
    const price = option.priceLine[interval];
    return { ...shared, description: current ? `${price} · ${words.currentMark}` : price };
  });
}

function Terms({ target, words }: { target: PlanTarget | null; words: PlanBillingWords["dialog"] }) {
  if (!target) return <Text>{words.alreadyCurrent}</Text>;
  const terms = words.terms(target);
  return (
    <Stack gap={1}>
      <Text weight="bold">{terms.title}</Text>
      {terms.body.map((line) => (
        <Text key={line} size="sm" color="secondary">
          {line}
        </Text>
      ))}
    </Stack>
  );
}

/** The change the chosen option and period make: none for nothing chosen, or for the plan and period paid today. */
function targetOf(option: PlanOption | undefined, plan: ChangeDialogProps["plan"], interval: BillingInterval): PlanTarget | null {
  if (option?.kind === "FREE") return { kind: "FREE" };
  if (!option || (option.id === plan.id && interval === plan.interval)) return null;
  return { kind: "PLAN", plan: option.id, interval };
}

/**
 * The change of plan or period. Mounted on each opening, so it always starts on
 * the period NOT paid today with the plan the account is on chosen. When that
 * plan is not among the options, nothing is chosen and no terms are drawn.
 */
export function ChangeDialog(props: ChangeDialogProps) {
  const { plan, options, words, pending, onConfirm, onClose } = props;
  const phone = useCompact(PHONE_WIDTH);
  const [interval, setInterval] = useState<BillingInterval>(plan.interval === "MONTH" ? "YEAR" : "MONTH");
  const [chosen, setChosen] = useState(`plan:${plan.id}`);

  const option = options.find((candidate) => valueOf(candidate) === chosen);
  const target = targetOf(option, plan, interval);
  const confirm = target ? words.terms(target).confirm : null;

  return (
    <Dialog
      open
      variant={phone ? "bottom-sheet" : "default"}
      size="sm"
      title={words.title}
      closeLabel={words.close}
      aria-label={words.title}
      onClose={onClose}
      dataTestId="billing-change-dialog"
    >
      <DialogContent>
        <Stack gap={2}>
          <ToggleGroup
            variant="exclusive"
            look="segmented"
            fullWidth
            aria-label={words.intervalLabel}
            value={interval}
            options={INTERVALS.map((value) => ({ value, label: words.intervals[value] }))}
            onChange={(_event, value: unknown) => {
              if (value === "MONTH" || value === "YEAR") setInterval(value);
            }}
          />
          <RadioGroup
            variant="cards"
            size="sm"
            indicator
            aria-label={words.optionsLabel}
            value={chosen}
            options={radioOptions(props, interval)}
            onChange={(_event, value) => setChosen(value)}
          />
          {option ? (
            <Box bordered="top" borderColor="divider" pt={2}>
              <Terms target={target} words={words} />
            </Box>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions alignment="left">
        {confirm !== null && target ? (
          <Button
            loading={pending}
            disabled={pending}
            onClick={() => onConfirm(target)}
            dataTestId="billing-confirm-change"
          >
            {confirm}
          </Button>
        ) : null}
        <Button variant="outline" onClick={onClose} dataTestId="billing-back">
          {words.back}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
