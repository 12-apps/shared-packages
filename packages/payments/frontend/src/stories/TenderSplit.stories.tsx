import { Box, Button, FormControlLabel, Paper, Radio, RadioGroup, Typography } from "@mui/material";
import { useState, type JSX, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

// Through the PUBLISHED entry point, deliberately: a symbol dropped from
// `tender-split/index.ts` should fail these stories the way it would fail a host.
import {
  EN_US_TENDER_SPLIT_COPY,
  PT_BR_TENDER_SPLIT_COPY,
  TenderSplit,
  readTenderSplit,
  type TenderOption,
  type TenderPick,
  type TenderSplitAnswer,
  type TenderSplitCopy,
  type TenderSplitProps,
} from "../tender-split";
import { playAmountTarget } from "./tender-amount-target";

/**
 * "How was it paid?" for money taken in person (`./tender-split`).
 *
 * Tap Dinheiro, then Crédito: the bill splits 50/50. Tap Débito: 33/33/34.
 * Type 200 into Dinheiro and the other two share what it leaves; only the ×
 * lets that 200 go. Type 500 into Dinheiro alone and the change shows. The
 * answer the host would receive prints under the panel.
 */
const meta: Meta = {
  title: "In person/Tender split",
  parameters: { layout: "centered" },
};
export default meta;

type Tender = "CASH" | "CREDIT" | "DEBIT" | "PIX";

/** A host's catalogue: its own names, and cash as the tender that gives change. */
const TENDERS: TenderOption<Tender>[] = [
  { id: "CASH", label: "Dinheiro", icon: <Glyph d="M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5" />, givesChange: true },
  { id: "CREDIT", label: "Crédito", icon: <Glyph d="M3 6h18v12H3zM3 10h18" />, givesChange: false },
  { id: "DEBIT", label: "Débito", icon: <Glyph d="M3 6h18v12H3zM6 14h3M13 14h5" />, givesChange: false },
  { id: "PIX", label: "Pix", icon: <Glyph d="M12 3l9 9-9 9-9-9z" />, givesChange: false },
];

function Glyph({ d }: { d: string }): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d={d} />
    </svg>
  );
}

/** The split's root flattened into the host's column, its actions ordered after the host's question. */
const QUESTION_BEFORE_ACTIONS_SX = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  "& > [data-testid='tender-split']": { display: "contents" },
  "& > [data-testid='tender-split'] > :last-child": { order: 1 },
} as const;

function Host({
  copy,
  locale,
  currency,
  totalCents,
  tenders = TENDERS,
  width = 360,
  scrollerHeight,
  pinActions,
  question,
  split,
  elevation,
}: {
  copy: TenderSplitCopy;
  locale: string;
  currency: string;
  totalCents: number;
  tenders?: TenderOption<Tender>[];
  width?: number;
  /** Caps the panel's height, so it scrolls the way a short dialog does. */
  scrollerHeight?: number;
  pinActions?: boolean;
  /** The panel's Paper elevation; a dialog's is 24. */
  elevation?: number;
  /** A control of the host's own, drawn between the cards and the actions. */
  question?: ReactNode;
  /** The props a host adds around the question, passed as they are. */
  split?: Pick<TenderSplitProps<Tender>, "beforeActions" | "headingStacksBelow" | "initialPick" | "surface">;
}): JSX.Element {
  const [answer, setAnswer] = useState<TenderSplitAnswer<Tender> | null>(null);
  return (
    <Box sx={{ width, maxWidth: "100%", display: "flex", flexDirection: "column", gap: 2 }}>
      <Paper elevation={elevation} sx={{ p: 2.5, ...(scrollerHeight === undefined ? {} : { maxHeight: scrollerHeight, overflowY: "auto" }) }} data-testid="story-panel">
        <Box sx={question === undefined ? undefined : QUESTION_BEFORE_ACTIONS_SX}>
          <TenderSplit
            tenders={tenders}
            totalCents={totalCents}
            copy={copy}
            locale={locale}
            currency={currency}
            onConfirm={setAnswer}
            onCancel={() => setAnswer(null)}
            pinActions={pinActions}
            {...split}
          />
          {question}
        </Box>
      </Paper>
      <Typography component="pre" variant="caption" data-testid="story-answer">
        {answer === null ? "" : JSON.stringify(answer, null, 2)}
      </Typography>
    </Box>
  );
}

export const PtBr: StoryObj = {
  name: "pt-BR, R$ 444,40",
  render: () => <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} />,
};

/**
 * FUT-4416 — tenders priced apart (the ticket's mesa: R$ 84,70 full, Pix
 * R$ 75,20, cash R$ 82,16, debit R$ 83,01): each card says what the bill
 * comes to paid that way, and a split prices each share pro rata.
 */
const PRICES: Record<Tender, number> = { CASH: 8216, CREDIT: 8470, DEBIT: 8301, PIX: 7520 };
const PRICED_TENDERS: TenderOption<Tender>[] = TENDERS.map((tender) => ({ ...tender, priceCents: PRICES[tender.id] }));

export const PricedPtBr: StoryObj = {
  name: "pt-BR, priced per tender, R$ 84,70",
  render: () => <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={8470} tenders={PRICED_TENDERS} />,
};

export const EnUs: StoryObj = {
  name: "en-US, $82.00",
  render: () => <Host copy={EN_US_TENDER_SPLIT_COPY} locale="en-US" currency="USD" totalCents={8200} />,
};

/**
 * `pinActions` in a padded panel too short for its cards. Pinned, cancel and
 * confirm stay at the foot while the cards scroll behind them: side by side
 * from 400px of split, one per row with the confirm on top below that. Not
 * pinned, they come after the cards and the panel scrolls to reach them.
 */
function shortPanel(width: number, pinActions: boolean, question?: ReactNode): JSX.Element {
  return (
    <Host
      copy={PT_BR_TENDER_SPLIT_COPY}
      locale="pt-BR"
      currency="BRL"
      totalCents={44440}
      width={width}
      scrollerHeight={260}
      pinActions={pinActions}
      question={question}
    />
  );
}

export const PinnedNarrow: StoryObj = {
  name: "Actions pinned, 360px",
  render: () => shortPanel(360, true),
};

export const PinnedWide: StoryObj = {
  name: "Actions pinned, 560px",
  render: () => shortPanel(560, true),
};

/**
 * The pinned foot on a dialog's surface in dark mode, where MUI lifts a raised
 * Paper with an overlay: the foot and the padding below it are one colour.
 */
export const PinnedOnDarkDialogSurface: StoryObj = {
  name: "Actions pinned on a dark dialog surface, 360px",
  globals: { theme: "dark" },
  render: () => (
    <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} scrollerHeight={260} pinActions elevation={24} split={{ surface: "raised" }} />
  ),
};

/**
 * A host's radios scroll under the pinned actions. A radio's invisible input
 * carries a z-index of 1 and comes later in the DOM: a tap near the left edge
 * of an action still belongs to the action, and the radio stays as it was.
 */
export const PinnedOverRadios: StoryObj = {
  name: "Actions pinned over a host's radios, 360px",
  render: () =>
    shortPanel(
      360,
      true,
      <RadioGroup defaultValue="1" data-testid="story-question">
        {["1", "2", "3"].map((value) => (
          <FormControlLabel key={value} value={value} control={<Radio />} label={`Gaveta ${value}`} />
        ))}
      </RadioGroup>,
    ),
};

const DRAWERS = (
  <RadioGroup defaultValue="1" data-testid="story-question">
    {["1", "2", "3"].map((value) => (
      <FormControlLabel key={value} value={value} control={<Radio />} label={`Gaveta ${value}`} />
    ))}
  </RadioGroup>
);

/**
 * `beforeActions`: the host's question drawn by the panel itself, just above
 * the actions, with no CSS of the host's reaching into the split. Pinned, it
 * scrolls with the cards and the actions stay at the foot.
 */
export const QuestionBeforeActions: StoryObj = {
  name: "A host's question before the actions, 360px",
  render: () => <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} split={{ beforeActions: DRAWERS }} />,
};

export const QuestionBeforePinnedActions: StoryObj = {
  name: "A host's question before pinned actions, 360px",
  render: () => (
    <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} scrollerHeight={260} pinActions split={{ beforeActions: DRAWERS }} />
  ),
};

const TWO_WORD_TENDERS: TenderOption<Tender>[] = TENDERS.map((tender) =>
  tender.id === "CREDIT" ? { ...tender, label: "Cartão de crédito" } : tender.id === "DEBIT" ? { ...tender, label: "Cartão de débito" } : tender,
);

/**
 * `headingStacksBelow`: at 390px a card is 144px wide inside, without its
 * padding and border, so by default (120) the glyph sits beside the name and a
 * long name breaks word by word; at 160 the glyph goes on top and the name gets
 * the whole card.
 */
export const HeadingBesideByDefault: StoryObj = {
  name: "Long names, glyph beside (default 120), 390px",
  render: () => <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} width={390} tenders={TWO_WORD_TENDERS} />,
};

export const HeadingStacksBelow160: StoryObj = {
  name: "Long names, glyph on top under 160px of card, 390px",
  render: () => (
    <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} width={390} tenders={TWO_WORD_TENDERS} split={{ headingStacksBelow: 160 }} />
  ),
};

/**
 * `initialPick`: the panel opens with Pix picked for the whole bill, as one
 * tap leaves it. The focus is on its amount, or on the confirm when asked.
 */
export const InitialPick: StoryObj = {
  name: "Opens with Pix picked, focus on its amount",
  render: () => <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} split={{ initialPick: { tender: "PIX" } }} />,
};

export const InitialPickFocusesConfirm: StoryObj = {
  name: "Opens with Pix picked, focus on the confirm",
  render: () => (
    <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} split={{ initialPick: { tender: "PIX", focus: "confirm" } }} />
  ),
};

export const UnpinnedNarrow: StoryObj = {
  name: "Actions not pinned, 360px",
  render: () => shortPanel(360, false),
};

export const UnpinnedWide: StoryObj = {
  name: "Actions not pinned, 560px",
  render: () => shortPanel(560, false),
};

/**
 * `picks` and `onPicks`: the host holds what is picked and typed. Type 500 into
 * Pix and it names the tender that passed the bill; take the panel away and
 * bring it back, and the amounts are as they were.
 */
function HeldPicks(): JSX.Element {
  const [picks, setPicks] = useState<TenderPick<Tender>[]>([]);
  const [shown, setShown] = useState(true);
  const { outcome, restCents } = readTenderSplit(picks, 44440, (id) => id === "CASH");
  return (
    <Box sx={{ width: 360, maxWidth: "100%", display: "flex", flexDirection: "column", gap: 2 }}>
      <Button onClick={() => setShown((now) => !now)} data-testid="story-toggle">
        {shown ? "Esconder" : "Mostrar"}
      </Button>
      {shown ? (
        <Paper sx={{ p: 2.5 }}>
          <TenderSplit
            tenders={TENDERS}
            totalCents={44440}
            copy={PT_BR_TENDER_SPLIT_COPY}
            locale="pt-BR"
            currency="BRL"
            onConfirm={() => undefined}
            picks={picks}
            onPicks={setPicks}
          />
        </Paper>
      ) : null}
      <Typography component="pre" variant="caption" data-testid="story-picks">
        {JSON.stringify({ picks, outcome, restCents }, null, 2)}
      </Typography>
    </Box>
  );
}

export const PicksHeldByTheHost: StoryObj = {
  name: "Picks held by the host",
  render: () => <HeldPicks />,
};

/** The amount takes a fingertip, two cards across a 320px phone and a 390px one. */
function amountTarget(width: number): StoryObj {
  return {
    name: `Amount target, ${width}px`,
    render: () => <Host copy={PT_BR_TENDER_SPLIT_COPY} locale="pt-BR" currency="BRL" totalCents={44440} width={width} />,
    play: ({ canvasElement }) => playAmountTarget(canvasElement, { width, removeReach: 0 }),
  };
}

export const AmountTarget320: StoryObj = amountTarget(320);

export const AmountTarget390: StoryObj = amountTarget(390);
