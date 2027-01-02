/**
 * How a small form is confirmed from its fields (FUT-9322), in words both
 * renderers share. `enter-confirms.ts` hears a browser's Enter on the box that
 * holds the fields; `enter-confirms.native.ts` the return key of each field. A
 * screen spreads both halves, and only one of them ever confirms: one press,
 * one confirm.
 */
export interface EnterConfirms<BoxProps, FieldProps> {
  /** Spread on the box that holds the fields. */
  boxProps: BoxProps;
  /** Spread on each field. */
  fieldProps: FieldProps;
}
