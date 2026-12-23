import type { ReactElement } from "react";

import { PlanBillingScreen } from "./plan-billing-screen";
import type { PlanBillingScreenProps } from "./types";

/** What a host binds once: its words and its two formatters. */
export type WebBillingConfig = Pick<PlanBillingScreenProps, "words" | "formatMoney" | "formatDate">;

export interface WebBilling {
  PlanScreen(props: Omit<PlanBillingScreenProps, keyof WebBillingConfig>): ReactElement;
}

export function createWebBilling(config: WebBillingConfig): WebBilling {
  return {
    PlanScreen: function BoundPlanScreen(props) {
      return <PlanBillingScreen {...config} {...props} />;
    },
  };
}
