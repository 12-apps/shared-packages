import { Dialog, DialogContent } from "@12-apps/ui/feedback/Dialog";

import type { CardFormControls, PlanBillingSlots, PlanBillingWords } from "./types";

/** The host's card form, in the side panel (a bottom sheet on a narrow window). */
export function CardPanel({
  words,
  cardForm,
  onSaved,
  onCancel,
}: CardFormControls & {
  words: PlanBillingWords["cardPanel"];
  cardForm: PlanBillingSlots["cardForm"];
}) {
  return (
    <Dialog
      open
      variant="side-panel"
      size="xs"
      title={words.title}
      closeLabel={words.close}
      aria-label={words.title}
      onClose={onCancel}
      dataTestId="billing-card-panel"
    >
      <DialogContent>{cardForm({ onSaved, onCancel })}</DialogContent>
    </Dialog>
  );
}
