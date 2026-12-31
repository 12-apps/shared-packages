import { ThemeContext } from '@emotion/react';
import useFormControl from '@mui/material/FormControl/useFormControl.js';
import type { InputLabelProps } from '@mui/material/InputLabel/index.js';
import InputLabel from '@mui/material/InputLabel/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { useInside } from '../../platform/on-page';
import { labelledTheme, type LabelledField } from './focused-label';

/** What the field around a label paints, for a field that paints more than its MUI variant says. */
export const LabelledFieldContext = React.createContext<{ variant?: LabelledField; floating?: boolean } | undefined>(undefined);

/** MUI's `InputLabel`, its focused colour a word of the theme's. Every field that floats a label draws this one. */
export const FieldLabel = React.forwardRef<HTMLLabelElement, InputLabelProps>((props, ref) => {
  const theme = useTheme();
  const muiFilled = useFormControl()?.variant === 'filled';
  const { variant, floating } = React.useContext(LabelledFieldContext) ?? { variant: muiFilled ? 'mui-filled' : undefined };
  const inside = useInside(labelledTheme(theme, variant, floating), theme);
  return (
    <ThemeContext.Provider value={inside}>
      <InputLabel ref={ref} {...props} />
    </ThemeContext.Provider>
  );
});

FieldLabel.displayName = 'FieldLabel';

/** The `slots` of a MUI `TextField` that draws it. */
export const FIELD_LABEL_SLOTS = { inputLabel: FieldLabel } as const;

const FROSTED = { variant: 'frosted' } as const;

const FrostedLabel = React.forwardRef<HTMLLabelElement, InputLabelProps>((props, ref) => (
  <LabelledFieldContext.Provider value={FROSTED}>
    <FieldLabel ref={ref} {...props} />
  </LabelledFieldContext.Provider>
));

FrostedLabel.displayName = 'FrostedLabel';

/** The same for a field drawn by `frostedFieldStyles`. */
export const FROSTED_LABEL_SLOTS = { inputLabel: FrostedLabel } as const;
