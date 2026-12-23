// RULE 1 violation fixture (FUT-7302) — linted as packages/card-terminal/src/react/<file>.
// The screens may name the ui library and no other sibling, not even one whose
// name starts the same way.
import { can } from '@12-apps/rbac';
import { icons } from '@12-apps/ui-icons';
import { helper } from '@repo/helpers';

export const wired = { can, icons, helper };
