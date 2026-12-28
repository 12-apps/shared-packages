import { Icon, type IconName } from '@12-apps/ui/icons';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { useState, type JSX } from 'react';

// Through the PUBLISHED native entry, as the web stories go through theirs.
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
} from '../tender-split/index.native';
import { playAmountTarget } from './tender-amount-target';

/** The web stories' panel, bills and prices (`TenderSplit.stories.tsx`), drawn by the native build. */
const meta: Meta = {
  title: 'In person/Tender split',
  parameters: { layout: 'padded' },
};
export default meta;

type Tender = 'CASH' | 'CREDIT' | 'DEBIT' | 'PIX';

const tender = (id: Tender, label: string, icon: IconName, givesChange = false): TenderOption<Tender> => ({
  id,
  label,
  icon: <Icon name={icon} size={22} color="primary" />,
  givesChange,
});

/** A host's catalogue: its own names, and cash as the tender that gives change. */
const TENDERS: TenderOption<Tender>[] = [
  tender('CASH', 'Dinheiro', 'LocalAtmOutlined', true),
  tender('CREDIT', 'Crédito', 'CreditCardOutlined'),
  tender('DEBIT', 'Débito', 'CreditScoreOutlined'),
  tender('PIX', 'Pix', 'QrCode'),
];

interface HostProps {
  copy?: TenderSplitCopy;
  locale?: string;
  currency?: string;
  totalCents?: number;
  tenders?: TenderOption<Tender>[];
  width?: number;
  /** Bounds the panel, as a sheet's body does: what `pinActions` fills. */
  height?: number;
  pinActions?: boolean;
  /** The props a host adds around the question, passed as they are. */
  split?: Pick<TenderSplitProps<Tender>, 'beforeActions' | 'headingStacksBelow' | 'initialPick'>;
}

function Host({
  copy = PT_BR_TENDER_SPLIT_COPY,
  locale = 'pt-BR',
  currency = 'BRL',
  totalCents = 44440,
  tenders = TENDERS,
  width = 360,
  height,
  pinActions,
  split,
}: HostProps): JSX.Element {
  const [answer, setAnswer] = useState<TenderSplitAnswer<Tender> | null>(null);
  return (
    <Box width={width} maxWidth="100%" direction="column" gap={2}>
      <Box bg="paper" radius={4} bordered p={2.5} direction="column" testID="story-panel" {...(height === undefined ? {} : { height })}>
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
      </Box>
      <Text variant="caption" testID="story-answer">
        {answer === null ? '' : JSON.stringify(answer)}
      </Text>
    </Box>
  );
}

export const PtBr: StoryObj = {
  name: 'pt-BR, R$ 444,40',
  render: () => <Host />,
};

/** FUT-4416: each card says what the bill comes to paid that way. */
const PRICES: Record<Tender, number> = { CASH: 8216, CREDIT: 8470, DEBIT: 8301, PIX: 7520 };
const PRICED_TENDERS = TENDERS.map((option) => ({ ...option, priceCents: PRICES[option.id] }));

export const PricedPtBr: StoryObj = {
  name: 'pt-BR, priced per tender, R$ 84,70',
  render: () => <Host totalCents={8470} tenders={PRICED_TENDERS} />,
};

export const EnUs: StoryObj = {
  name: 'en-US, $82.00',
  render: () => <Host copy={EN_US_TENDER_SPLIT_COPY} locale="en-US" currency="USD" totalCents={8200} />,
};

const LONG_TENDERS: TenderOption<Tender>[] = [
  tender('CASH', 'Dinheiro recebido no balcão', 'LocalAtmOutlined', true),
  tender('CREDIT', 'Cartão de crédito parcelado', 'CreditCardOutlined'),
  tender('DEBIT', 'Cartão de débito na maquininha', 'CreditScoreOutlined'),
  tender('PIX', 'Pix copia e cola', 'QrCode'),
];

/** Long names and a six-figure bill: the names wrap, no figure is cut. */
export const LongNames: StoryObj = {
  name: 'pt-BR, long names, R$ 123.456,78',
  render: () => <Host totalCents={12345678} tenders={LONG_TENDERS} />,
};

/**
 * `pinActions` in a panel too short for its cards: the cards scroll and the
 * actions stay under them, side by side from 400px of split and one per row,
 * the confirm on top, below that.
 */
export const PinnedNarrow: StoryObj = {
  name: 'Actions pinned, 360px',
  render: () => <Host height={320} pinActions />,
};

export const PinnedWide: StoryObj = {
  name: 'Actions pinned, 560px',
  render: () => <Host width={560} height={280} pinActions />,
};

/** A host's own question: which drawer the cash goes into. */
const DRAWERS = (
  <Box direction="column" gap={1} testID="story-question">
    <Text weight="medium">Em qual gaveta entra o dinheiro?</Text>
    <Box direction="row" gap={1}>
      <Button variant="outline" color="neutral">Gaveta 1</Button>
      <Button variant="outline" color="neutral">Gaveta 2</Button>
    </Box>
  </Box>
);

/** `beforeActions`: the host's question drawn by the panel, just above the actions; pinned, it scrolls with the cards. */
export const QuestionBeforeActions: StoryObj = {
  name: "A host's question before the actions, 360px",
  render: () => <Host split={{ beforeActions: DRAWERS }} />,
};

export const QuestionBeforePinnedActions: StoryObj = {
  name: "A host's question before pinned actions, 360px",
  render: () => <Host height={320} pinActions split={{ beforeActions: DRAWERS }} />,
};

const TWO_WORD_TENDERS: TenderOption<Tender>[] = [
  tender('CASH', 'Dinheiro', 'LocalAtmOutlined', true),
  tender('CREDIT', 'Cartão de crédito', 'CreditCardOutlined'),
  tender('DEBIT', 'Cartão de débito', 'CreditScoreOutlined'),
  tender('PIX', 'Pix', 'QrCode'),
];

/** `headingStacksBelow`: at 390px a card is 127px wide inside its padding and border; by default (120) the glyph sits beside the name, at 160 it goes on top. */
export const HeadingBesideByDefault: StoryObj = {
  name: 'Long names, glyph beside (default 120), 390px',
  render: () => <Host width={390} tenders={TWO_WORD_TENDERS} />,
};

export const HeadingStacksBelow160: StoryObj = {
  name: 'Long names, glyph on top under 160px of card, 390px',
  render: () => <Host width={390} tenders={TWO_WORD_TENDERS} split={{ headingStacksBelow: 160 }} />,
};

/** `initialPick`: the panel opens with Pix picked for the whole bill, the focus on its amount, or on the confirm when asked. */
export const InitialPick: StoryObj = {
  name: 'Opens with Pix picked, focus on its amount',
  render: () => <Host split={{ initialPick: { tender: 'PIX' } }} />,
};

export const InitialPickFocusesConfirm: StoryObj = {
  name: 'Opens with Pix picked, focus on the confirm',
  render: () => <Host split={{ initialPick: { tender: 'PIX', focus: 'confirm' } }} />,
};

/** `picks` and `onPicks`: the panel goes and comes back with its amounts, and the host reads them. */
function HeldPicks(): JSX.Element {
  const [picks, setPicks] = useState<TenderPick<Tender>[]>([]);
  const [shown, setShown] = useState(true);
  const { outcome, restCents } = readTenderSplit(picks, 44440, (id) => id === 'CASH');
  return (
    <Box width={360} maxWidth="100%" direction="column" gap={2}>
      <Button variant="text" onClick={() => setShown((now) => !now)} testID="story-toggle">
        {shown ? 'Esconder' : 'Mostrar'}
      </Button>
      {shown ? (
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
      ) : null}
      <Text variant="caption" testID="story-picks">
        {JSON.stringify({ picks, outcome, restCents })}
      </Text>
    </Box>
  );
}

export const PicksHeldByTheHost: StoryObj = {
  name: 'Picks held by the host',
  render: () => <HeldPicks />,
};

/** Past its edge the remove control answers 8dp more, on a device: the amount's target starts under that. */
const REMOVE_REACH = 8;

/** The amount takes a fingertip, two cards across a 320px phone and a 390px one. */
export const AmountTarget320: StoryObj = {
  name: 'Amount target, 320px',
  render: () => <Host width={320} />,
  play: ({ canvasElement }) => playAmountTarget(canvasElement, { width: 320, removeReach: REMOVE_REACH }),
};

export const AmountTarget390: StoryObj = {
  name: 'Amount target, 390px',
  render: () => <Host width={390} />,
  play: ({ canvasElement }) => playAmountTarget(canvasElement, { width: 390, removeReach: REMOVE_REACH }),
};
