"use client";

import type { JSX } from "react";

import { HeaderButton } from "@12-apps/ui/form/HeaderButton";
import { Icon } from "@12-apps/ui/icons";
import Add from "@12-apps/ui/icons/glyphs/Add";
import { Dashboard } from "@12-apps/ui/layout/Dashboard";
import { exportRows } from "@12-apps/ui/utils";

import type { CompleteDiscountsWebCopy } from "./copy";
import type { DiscountListItem } from "./row";
import { discountExportColumns } from "./table-config";

/** The header's controls: the explainer, the export, and the create button. */
export function HeaderControls({
  rows,
  copy,
  onCreate,
}: {
  rows: DiscountListItem[];
  copy: CompleteDiscountsWebCopy;
  onCreate: () => void;
}): JSX.Element {
  return (
    <>
      <Dashboard.Info title={copy.screen.aboutTitle} ariaLabel={copy.screen.aboutTitle}>
        {copy.screen.aboutBody}
      </Dashboard.Info>
      <Dashboard.Spacer />
      <Dashboard.Export
        label={copy.screen.exportAction}
        formats={[
          { id: "csv", label: "CSV (.csv)" },
          { id: "json", label: "JSON (.json)" },
        ]}
        onExport={(format) =>
          exportRows(
            format === "json" ? "json" : "csv",
            rows,
            discountExportColumns(copy),
            copy.screen.exportFileName,
          )
        }
      />
      <Dashboard.Action>
        <HeaderButton
          text={copy.screen.create}
          icon={<Icon glyph={Add} size="sm" />}
          onClick={onCreate}
          dataTestId="new-discount-button"
        />
      </Dashboard.Action>
    </>
  );
}
