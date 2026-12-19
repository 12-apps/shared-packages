import { Box } from "@mui/material";
import type { JSX } from "react";

import type { ListTopInput } from "./list-top";
import { WalletBlock } from "./wallet-block";

/**
 * What the top of Pagamento draws (FUT-3685): the "PAGAMENTO RÁPIDO" block —
 * loaded only when `ListTop` decides there is one to draw (FUT-3711). The CPF
 * the wallets need is asked in the bar, never here (FUT-7559).
 */
export function ListTopBody({ props, held, waiting, failure, onGoogle, onApple }: ListTopInput): JSX.Element {
  const { list, cap } = props;
  return (
    <Box data-testid="list-top" sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
      <WalletBlock cap={cap} copy={list.copy} held={held} waiting={waiting} failure={failure} onGoogle={onGoogle} onApple={onApple} />
    </Box>
  );
}
