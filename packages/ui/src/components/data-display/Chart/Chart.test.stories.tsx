import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, fn, spyOn, userEvent, waitFor, within } from 'storybook/test';

import { Chart } from './Chart';
import { Button } from '../../form/Button';

const meta: Meta<typeof Chart> = {
  title: 'Charts/Chart/Tests',
  component: Chart,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:Chart'],
};

export default meta;
export type Story = StoryObj<typeof meta>;

// Test data
const testData = [
  { name: 'Jan', sales: 4000 },
  { name: 'Feb', sales: 3000 },
  { name: 'Mar', sales: 2000 },
];

// Basic interaction test
export const BasicInteraction: Story = {
  args: {
    type: 'line',
    data: testData,
    series: [{ dataKey: 'sales', name: 'Sales' }],
    title: 'Test Chart',
    onClick: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Test Chart');
    expect(title).toBeInTheDocument();
  },
};

export const FormInteraction: Story = {
  args: {
    type: 'bar',
    data: testData,
    series: [{ dataKey: 'sales', name: 'Sales' }],
    title: 'Bar Test',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Bar Test');
    expect(title).toBeInTheDocument();
  },
};

export const KeyboardNavigation: Story = {
  args: {
    type: 'line',
    data: testData,
    title: 'Keyboard Test',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Keyboard Test');
    expect(title).toBeInTheDocument();
  },
};

export const ScreenReader: Story = {
  args: {
    type: 'pie',
    data: [{ name: 'A', value: 50 }],
    title: 'Accessibility Test',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Accessibility Test');
    expect(title).toBeInTheDocument();
  },
};

export const FocusManagement: Story = {
  args: {
    type: 'bar',
    data: testData,
    title: 'Focus Test',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Focus Test');
    expect(title).toBeInTheDocument();
  },
};

export const ResponsiveDesign: Story = {
  args: {
    type: 'line',
    data: testData,
    title: 'Responsive Test',
    responsive: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Responsive Test');
    expect(title).toBeInTheDocument();
  },
};

export const ThemeVariations: Story = {
  args: {
    type: 'area',
    data: testData,
    title: 'Theme Test',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Theme Test');
    expect(title).toBeInTheDocument();
  },
};

export const VisualStates: Story = {
  args: {
    type: 'bar',
    data: testData,
    title: 'Visual Test',
    variant: 'elevated',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Visual Test');
    expect(title).toBeInTheDocument();
  },
};

export const Performance: Story = {
  args: {
    type: 'line',
    data: testData,
    title: 'Performance Test',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Performance Test');
    expect(title).toBeInTheDocument();
  },
};

export const EdgeCases: Story = {
  args: {
    type: 'line',
    data: [{ name: 'Single', value: 42 }],
    title: 'Edge Test',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Edge Test');
    expect(title).toBeInTheDocument();
  },
};

export const Integration: Story = {
  args: {
    type: 'composed',
    data: testData,
    title: 'Integration Test',
    showLegend: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByText('Integration Test');
    expect(title).toBeInTheDocument();
  },
};

/** FUT-145: a comparison period drawn dashed and thinner, in a composed chart. */
export const DashedComparisonLine: Story = {
  // It reads recharts' own DOM classes; `Chart.native.test.tsx` holds the same strokes natively.
  tags: ['native-skip'],
  args: {
    type: 'composed',
    width: 480,
    height: 240,
    data: [
      { name: 'Seg', now: 4000, before: 3600 },
      { name: 'Ter', now: 3000, before: 3300 },
      { name: 'Qua', now: 5000, before: 4100 },
    ],
    series: [
      { dataKey: 'now', name: 'This period', type: 'area', fillOpacity: 0.15, strokeWidth: 3 },
      { dataKey: 'before', name: 'Previous period', type: 'line', strokeDasharray: '6 4', strokeWidth: 1.5 },
    ],
    title: 'Dashed comparison',
  },
  play: async ({ canvasElement, step }) => {
    await step('The comparison line is drawn dashed, at its declared width', async () => {
      // The draw-in animation writes its own dash; wait for it to settle.
      await waitFor(
        () => expect(canvasElement.querySelector('.recharts-line-curve')).toHaveAttribute('stroke-dasharray', '6 4'),
        { timeout: 5000 },
      );
      await expect(canvasElement.querySelector('.recharts-line-curve')).toHaveAttribute('stroke-width', '1.5');
    });
    await step('The area keeps its declared fill opacity', async () => {
      await expect(canvasElement.querySelector('.recharts-area-area')).toHaveAttribute('fill-opacity', '0.15');
    });
    await step('The legend marks the dashed series as a dashed rule', async () => {
      await expect(canvasElement.querySelectorAll('[data-legend-dashed="true"]')).toHaveLength(1);
    });
  },
};

/** A radar's grid and axes are only lines: nothing dark lies under its series. */
export const RadarSeriesOnly: Story = {
  parameters: { layout: 'padded' },
  args: {
    type: 'radar',
    data: [
      { skill: 'Design', atual: 80 },
      { skill: 'Dados', atual: 60 },
      { skill: 'Vendas', atual: 70 },
    ],
    xAxisKey: 'skill',
    animate: false,
  },
  play: async ({ canvasElement }) => {
    const filled = () =>
      [...canvasElement.querySelectorAll('svg path, svg polygon')]
        .filter((shape) => shape.getBoundingClientRect().width > 100 && getComputedStyle(shape).fill !== 'none')
        .map((shape) => Number(getComputedStyle(shape).fillOpacity));
    // The series is see-through; a filled grid or axis would be solid.
    await waitFor(() => expect(filled()).toContain(0.6), { timeout: 5000 });
    await expect(filled()).toEqual([0.6]);
  },
};

/** Every name beside a radar, and that each is inside the drawing. */
const radarNames = (canvasElement: HTMLElement): Array<string | null> => {
  const drawing = canvasElement.querySelector('svg.recharts-surface')!.getBoundingClientRect();
  return [...canvasElement.querySelectorAll('.recharts-polar-angle-axis-tick-value')].map((name) => {
    const { left, right } = name.getBoundingClientRect();
    expect(left).toBeGreaterThanOrEqual(drawing.left);
    expect(right).toBeLessThanOrEqual(drawing.right);
    return name.textContent;
  });
};

/** Waits until the chart has drawn itself: it goes through other sizes on the way, and any of them could pass a check. */
const atRest = async (canvasElement: HTMLElement) => {
  const seen: string[] = [];
  await waitFor(
    () => {
      seen.push(canvasElement.innerHTML);
      expect(seen.at(-1)).toBe(seen.at(-2));
    },
    { interval: 250, timeout: 5000 },
  );
};

const SKILLS = ['JavaScript', 'React', 'Node.js', 'Python', 'Database', 'DevOps'];

/** The names beside a radar are read whole: its circle gives way to them, and only to them. */
export const RadarNamesInside: Story = {
  // It reads recharts' own elements. Native's is in `ChartRound.native.test.tsx`: 'makes its circle smaller for a long name'.
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  args: { type: 'radar', data: SKILLS.map((skill, i) => ({ skill, level: 90 - 5 * i })), xAxisKey: 'skill', animate: false },
  play: async ({ canvasElement }) => {
    const box = (selector: string) => canvasElement.querySelector(selector)!.getBoundingClientRect();
    try {
      for (const width of [320, 390, 900]) {
        canvasElement.style.width = `${width}px`;
        await waitFor(() => {
          // The card's own padding and the page's are inside the width.
          expect(Math.abs(width - 64 - box('svg.recharts-surface').width)).toBeLessThan(35);
          expect(radarNames(canvasElement)).toEqual(SKILLS);
          // The values across the axis are not written over each other, however small the circle.
          const values = [...canvasElement.querySelectorAll('.recharts-polar-radius-axis-tick-value')].filter((value) => value.textContent);
          const places = values.map((value) => value.getBoundingClientRect());
          expect(places.length).toBeGreaterThan(1);
          for (const [i, place] of places.slice(1).entries()) expect(place.left).toBeGreaterThanOrEqual(places[i]!.right - 3);
        });
      }
      // Where they fit, the circle is recharts' own: 80% of the height that the margins and the legend leave.
      const left = box('svg.recharts-surface').height - 40 - box('.recharts-legend-wrapper').height;
      await waitFor(() => expect(box('.recharts-polar-angle-axis-line').height).toBeCloseTo(0.8 * left, 0));
    } finally {
      canvasElement.style.width = '';
    }
  },
};

/** A name that half the circle still leaves no room for ends in an ellipsis, inside the drawing. */
export const RadarNameTooLong: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  args: {
    type: 'radar',
    data: ['Preço', 'Atendimento no balcão da loja do centro', 'Entrega'].map((tema, i) => ({ tema, nota: 9 - i })),
    xAxisKey: 'tema',
    animate: false,
  },
  play: async ({ canvasElement }) => {
    canvasElement.style.width = '320px';
    try {
      await waitFor(() => expect(radarNames(canvasElement)).toEqual(['Preço', expect.stringMatching(/^Atend.*…$/), 'Entrega']));
    } finally {
      canvasElement.style.width = '';
    }
  },
};

/** At 320 px, a radar's names are these, whole and inside the drawing. */
const namesAt320 =
  (names: string[]): Story['play'] =>
  async ({ canvasElement }) => {
    canvasElement.style.width = '320px';
    try {
      await atRest(canvasElement);
      await expect(canvasElement.querySelector('svg.recharts-surface')!.getBoundingClientRect().width).toBeLessThan(320);
      await expect(radarNames(canvasElement)).toEqual(names);
    } finally {
      canvasElement.style.width = '';
    }
  };

const TOPICS = ['Preço', 'Qualidade', 'Entrega', 'Pedidos'];
const topicRows = (names: Array<string | null>) => names.map((topic, i) => ({ topic, score: 9 - i }));

/** A row with no name has no spoke, so it moves no other name: each is given the room of the place it stands in. */
export const RadarRowWithNoName: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  args: { type: 'radar', data: topicRows([null, ...TOPICS]), xAxisKey: 'topic', animate: false },
  play: namesAt320(TOPICS),
};

/** Two rows of one name share a spoke on the web, and it counts once. */
export const RadarNameTwice: Story = {
  ...RadarRowWithNoName,
  tags: ['native-skip'],
  args: { ...RadarRowWithNoName.args, data: topicRows(['Preço', ...TOPICS]) },
};

/** On a circle made smaller, the values of the radar's axis are thinned until none covers the next. */
export const RadarValuesThinned: Story = {
  ...RadarRowWithNoName,
  tags: ['native-skip'],
  args: { ...RadarRowWithNoName.args, data: topicRows(['Preço', 'Entrega rápida', 'Atendimento', 'Qualidade']) },
  play: async ({ canvasElement }) => {
    const written = async (width: string) => {
      canvasElement.style.width = width;
      await atRest(canvasElement);
      return [...canvasElement.querySelectorAll('.recharts-polar-radius-axis-tick-value')]
        .filter((value) => value.textContent)
        .map((value) => value.getBoundingClientRect());
    };
    try {
      const all = await written('900px');
      const few = await written('320px');
      await expect(few.length).toBeGreaterThan(1);
      few.slice(1).forEach((value, i) => expect(value.left).toBeGreaterThanOrEqual(few[i]!.right));
      await expect(few.length).toBeLessThan(all.length);
    } finally {
      canvasElement.style.width = '';
    }
  },
};

/** A font of one glyph, a wide box for every letter of Basic Latin, drawn for this story. */
const WIDE_FONT =
  'AAEAAAAKAIAAAwAgT1MvMkT/RZ4AAAEoAAAAYGNtYXAAXwG+AAABkAAAAPJnbHlmsgqyCQAAAowAAAA0aGVhZDBE4Y4AAACsAAAANmhoZWEFrAJaAAAA5AAAACRobXR4Au4AMgAAAYgAAAAGbG9jYQAaAA0AAAKEAAAABm1heHAABAAGAAABCAAAACBuYW1lRz1wbgAAAsAAAABXcG9zdAADAAAAAAMYAAAAIAABAAAAAQAAtkv86F8PPPUAAwPoAAAAAOdSTysAAAAA51JPKwAyAAACWAJYAAAAAwACAAAAAAAAAAEAAAMg/zgAAAK8ADIAZAJYAAEAAAAAAAAAAAAAAAAAAAABAAEAAAACAAQAAQAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAwK8AZAABQAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAPz8/PwAAACAAfgMgAAAAAAMgAMgAAAAAAAAAAAAAAAAAAAAgAAACvAAyADIAAAAAAAIAAAADAAAAFAADAAEAAAAUAAQA3gAAAAQABAABAAAAfv//AAAAIP//AAAAAQAEAAAAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAAAAAANABoAAAABADIAAAJYAlgAAwAAMxEhETICJgJY/agAAAEAMgAAAlgCWAADAAAzESERMgImAlj9qAAAAAAEADYAAQAAAAAAAQAEAAAAAQAAAAAAAgAHAAQAAwABBAkAAQAIAAsAAwABBAkAAgAOABNXaWRlUmVndWxhcgBXAGkAZABlAFIAZQBnAHUAbABhAHIAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

/** At 320 px, a web font that arrives after the radar is drawn makes its names wider with no render, and they are still whole and inside. */
const namesInLateFont =
  (names: string[], letters?: string): Story['play'] =>
  async ({ canvasElement }) => {
    const late = new FontFace('Late Wide', `url(data:font/ttf;base64,${WIDE_FONT})`, { unicodeRange: letters });
    const widest = () => Math.max(...[...canvasElement.querySelectorAll('.recharts-polar-angle-axis-tick-value')].map((name) => name.getBoundingClientRect().width));
    canvasElement.style.fontFamily = "'Late Wide', sans-serif";
    canvasElement.style.width = '320px';
    try {
      await waitFor(() => {
        expect(canvasElement.querySelector('svg.recharts-surface')!.getBoundingClientRect().width).toBeLessThan(320);
        expect(radarNames(canvasElement)).toEqual(names);
      });
      // First at rest: a render still to come from the new width would measure the names again by itself.
      await atRest(canvasElement);
      const before = widest();
      document.fonts.add(late);
      await waitFor(() => expect(widest()).toBeGreaterThan(before * 1.2));
      await waitFor(() => expect(radarNames(canvasElement)).toEqual(names));
    } finally {
      document.fonts.delete(late);
      canvasElement.style.fontFamily = '';
      canvasElement.style.width = '';
    }
  };

/** A web font that arrives after the radar is drawn makes the names wider with no render: they are measured again. */
export const RadarNamesInLateFont: Story = {
  // The web's only: `document.fonts` tells that a font has arrived.
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  args: RadarNamesInside.args,
  play: namesInLateFont(SKILLS),
};

const RARE_LETTERS = ['Preço', 'jlljll', 'Kcd', 'llcjll'];

/** The same with a font of only the letters that the watched words do not have: those keep their size, and only the font's arrival tells. */
export const RadarNamesInLateFontOfFewLetters: Story = {
  ...RadarNamesInLateFont,
  tags: ['native-skip'],
  args: { ...RadarRowWithNoName.args, data: topicRows(RARE_LETTERS) },
  play: namesInLateFont(RARE_LETTERS, 'U+49-5A, U+63-64, U+6A-6C, U+70-71, U+77-7A'),
};

/** A name at the top or the bottom has the whole width of the drawing, and one longer than that ends in an ellipsis. */
export const RadarNameOverTheTop: Story = {
  ...RadarRowWithNoName,
  // It reads recharts' own elements. Native's is in `ChartRound.native.test.tsx`: 'cuts a name at the top at the edges of the drawing'.
  tags: ['native-skip'],
  args: { ...RadarRowWithNoName.args, data: topicRows(['Variedade de pratos do almoço', 'Preço', 'Atendimento de toda a equipe', 'Sabor']) },
  play: async ({ canvasElement }) => {
    const box = (selector: string) => canvasElement.querySelector(selector)!.getBoundingClientRect();
    const drawnAt = async (width: number) => {
      canvasElement.style.width = `${width}px`;
      await atRest(canvasElement);
      return box('svg.recharts-surface').width;
    };
    try {
      const around = 500 - (await drawnAt(500));
      const [top, , bottom] = [...canvasElement.querySelectorAll('.recharts-polar-angle-axis-tick-value')].map((name) => name.getBoundingClientRect().width);
      // So that the first is cut before the second is.
      await expect(top).toBeGreaterThan(bottom!);
      for (const [length, names] of [
        [top!, [expect.stringMatching(/^Variedade.*…$/), 'Preço', 'Atendimento de toda a equipe', 'Sabor']],
        [bottom!, [expect.stringMatching(/^Variedade.*…$/), 'Preço', expect.stringMatching(/^Atendimento.*…$/), 'Sabor']],
      ] as const) {
        // Just over its room: cut. Just under: whole.
        await drawnAt(around + Math.floor(length) - 1);
        await expect(radarNames(canvasElement)).toEqual(names);
        await drawnAt(around + Math.ceil(length) + 1);
        await expect(radarNames(canvasElement)).toContain(length === top ? 'Variedade de pratos do almoço' : 'Atendimento de toda a equipe');
      }
    } finally {
      canvasElement.style.width = '';
    }
  },
};

/** A value of the axis that would be written over a name is left out, and no other is. */
export const RadarValuesClearOfNames: Story = {
  ...RadarRowWithNoName,
  tags: ['native-skip'],
  render: () => (
    <>
      {[3, 4, 5, 6, 8].map((rows) => (
        <div key={rows} data-testid={`rows-${rows}`}>
          <Chart type="radar" data={topicRows([...TOPICS, 'Limpeza', 'Sabor', 'Tempo', 'Porção'].slice(0, rows))} xAxisKey="topic" animate={false} />
        </div>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const textsOf = (rows: number, axis: 'angle' | 'radius') =>
      [...canvas.getByTestId(`rows-${rows}`).querySelectorAll(`.recharts-polar-${axis}-axis-tick-value`)]
        .filter((text) => text.textContent)
        .map((text) => ({ text: text.textContent, box: text.getBoundingClientRect() }));
    try {
      for (const width of [320, 390, 900]) {
        canvasElement.style.width = `${width}px`;
        await atRest(canvasElement);
        for (const rows of [3, 4, 5, 6, 8]) {
          const values = textsOf(rows, 'radius');
          await expect(values.length).toBeGreaterThan(1);
          for (const { box: name } of textsOf(rows, 'angle')) {
            // A box is a little taller than its letters.
            const over = values.filter(({ box }) => box.right - 2 > name.left && box.left + 2 < name.right && box.bottom - 2 > name.top && box.top + 2 < name.bottom);
            await expect(over.map(({ text }) => text)).toEqual([]);
          }
        }
      }
      // Only four names and eight have one straight right, where the last value stands.
      await expect([3, 4, 5, 6, 8].map((rows) => textsOf(rows, 'radius').map(({ text }) => text).join(' '))).toEqual([
        '0 3 6 9 12',
        '0 3 6 9',
        '0 3 6 9 12',
        '0 3 6 9 12',
        '0 3 6 9',
      ]);
    } finally {
      canvasElement.style.width = '';
    }
  },
};

/** Right to left, a radar's names and values stand where they do left to right, so the same values are left out. */
export const RadarValuesRightToLeft: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  render: () => (
    <>
      {[3, 4, 8].flatMap((rows) =>
        (['ltr', 'rtl'] as const).map((dir) => (
          <div key={`${dir}-${rows}`} data-testid={`${dir}-${rows}`} dir={dir}>
            <Chart type="radar" data={topicRows([...TOPICS, 'Limpeza', 'Sabor', 'Tempo', 'Porção'].slice(0, rows))} xAxisKey="topic" animate={false} />
          </div>
        )),
      )}
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    /** Each word beside the circle or on its axis, and its box in the drawing. */
    const placesOf = (id: string) => {
      const drawing = canvas.getByTestId(id).querySelector('svg.recharts-surface')!;
      const { left, top } = drawing.getBoundingClientRect();
      return [...drawing.querySelectorAll('.recharts-polar-angle-axis-tick-value, .recharts-polar-radius-axis-tick-value')]
        .filter((text) => text.textContent)
        .map((text) => ({ text: text.textContent, box: text.getBoundingClientRect() }))
        .map(({ text, box }) => ({ text, at: [box.left - left, box.right - left, box.top - top, box.bottom - top] }));
    };
    try {
      for (const width of [320, 390, 900]) {
        canvasElement.style.width = `${width}px`;
        await atRest(canvasElement);
        for (const rows of [3, 4, 8]) {
          const [ltr, rtl] = [placesOf(`ltr-${rows}`), placesOf(`rtl-${rows}`)];
          await expect(rtl.map(({ text }) => text)).toEqual(ltr.map(({ text }) => text));
          for (const [i, { at }] of rtl.entries()) for (const [side, edge] of at.entries()) await expect(Math.abs(edge - ltr[i]!.at[side]!)).toBeLessThanOrEqual(1);
        }
      }
      const values = [...canvas.getByTestId('rtl-4').querySelectorAll('.recharts-polar-radius-axis-tick-value')].map((text) => text.textContent);
      await expect(values).toEqual(['0', '3', '6', '9']);
    } finally {
      canvasElement.style.width = '';
    }
  },
};

/** A page that turns with no render leaves a radar's names and values where they were, whichever way it read. */
export const RadarPageTurns: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  render: () => (
    <>
      {(['ltr', 'rtl'] as const).map((dir) => (
        <div key={dir} data-testid={dir} dir={dir}>
          <Chart type="radar" data={topicRows(TOPICS)} xAxisKey="topic" animate={false} />
        </div>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    try {
      for (const width of [390, 900]) {
        canvasElement.style.width = `${width}px`;
        for (const [from, to] of [['ltr', 'rtl'], ['rtl', 'ltr']] as const) {
          const page = canvas.getByTestId(from);
          const edges = () => {
            const { left } = page.querySelector('svg.recharts-surface')!.getBoundingClientRect();
            return [...page.querySelectorAll('.recharts-polar-angle-axis-tick-value, .recharts-polar-radius-axis-tick-value')]
              .map((text) => text.getBoundingClientRect())
              .flatMap((box) => [box.left - left, box.right - left]);
          };
          page.dir = from;
          await atRest(canvasElement);
          const before = edges();
          await expect(before.length).toBeGreaterThan(TOPICS.length * 2);
          page.dir = to;
          await atRest(canvasElement);
          const after = edges();
          await expect(after.length).toBe(before.length);
          for (const [i, edge] of after.entries()) await expect(Math.abs(edge - before[i]!)).toBeLessThanOrEqual(1);
          page.dir = from;
        }
      }
    } finally {
      canvasElement.style.width = '';
    }
  },
};

const LONG_TOPICS = topicRows(['Variedade de pratos do almoço executivo', 'Qualidade', 'Entrega', 'Pedidos']);

/** Capitals and a space between words make the names wider: they stay in the drawing, whether they were there or are put on with no render. */
export const RadarNamesInAnotherCase: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  render: () => (
    <>
      {([undefined, { textTransform: 'uppercase' }, { wordSpacing: 10 }] as const).map((style) => (
        <div key={JSON.stringify(style)} data-testid={Object.keys(style ?? { plain: true })[0]} style={{ width: 320, ...style }}>
          <Chart type="radar" data={LONG_TOPICS} xAxisKey="topic" animate={false} />
        </div>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await atRest(canvasElement);
    const plain = canvas.getByTestId('plain');
    const first = radarNames(plain);
    for (const [property, value] of [
      ['textTransform', 'uppercase'],
      ['wordSpacing', '10px'],
    ] as const) {
      const fromTheStart = radarNames(canvas.getByTestId(property));
      await expect(fromTheStart[0]).toMatch(/^Variedade de.*…$/);
      // Fewer letters have room than without the style.
      await expect(fromTheStart[0]!.length).toBeLessThan(first[0]!.length);
      plain.style[property] = value;
      await waitFor(() => expect(radarNames(plain)).toEqual(fromTheStart));
      plain.style[property] = '';
      await waitFor(() => expect(radarNames(plain)).toEqual(first));
    }
  },
};

const FONTED = topicRows(['Preço', 'Entrega rápida', 'Atendimento', 'Qualidade']);

/** A radar that a press takes away. The font around it is changed by the page's style alone, never by a render. */
const RadarInAFont = (): React.ReactElement => {
  const [shown, setShown] = React.useState(true);
  return (
    <div data-testid="around" style={{ width: 340, fontFamily: 'sans-serif' }}>
      <Button onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</Button>
      {shown ? <Chart type="radar" data={FONTED} xAxisKey="topic" animate={false} /> : null}
    </div>
  );
};

/** The names are measured again when the font around the radar changes with no render, with no loop, and not after it has gone. */
export const RadarNamesInAnotherFont: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  render: () => <RadarInAFont />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const around = canvas.getByTestId('around');
    const wide = new FontFace('Loaded Wide', `url(data:font/ttf;base64,${WIDE_FONT})`);
    const press = async (name: string) => {
      await userEvent.click(canvas.getByRole('button', { name }));
    };
    const observe = spyOn(ResizeObserver.prototype, 'observe');
    const disconnect = spyOn(ResizeObserver.prototype, 'disconnect');
    // By hand, not a spy: a press reads thousands of styles, and a spy keeps a record of each.
    const realStyle = window.getComputedStyle;
    const reads = new Map<Element, number>();
    // eslint-disable-next-line test-flakiness/no-global-state-mutation -- counted during this play only, and put back in its `finally`.
    window.getComputedStyle = (element, pseudo) => {
      reads.set(element, (reads.get(element) ?? 0) + 1);
      return realStyle.call(window, element, pseudo);
    };
    try {
      // Loaded before it is used, so no `loadingdone` tells of the change.
      document.fonts.add(await wide.load());
      await atRest(canvasElement);
      const first = radarNames(canvasElement);
      await press('Hide');
      await press('Show');
      await atRest(canvasElement);
      // The one on the page: the play may start before the first radar is watched, and that one has gone.
      const at = observe.mock.calls.findIndex(([element]) => element instanceof SVGTextElement && canvasElement.contains(element));
      const sample = observe.mock.calls[at]![0];
      const observer = observe.mock.contexts[at]!;
      // Nobody reads the watched words: not on the screen, nor through it.
      await expect(getComputedStyle(sample).visibility).toBe('hidden');
      await expect(sample).toHaveAttribute('aria-hidden', 'true');
      await expect(getComputedStyle(sample).display).not.toBe('none');

      // Less those of every element on the page, which Storybook reads by itself now and then: the radar reads no other of its drawing.
      const readsOf = (element: Element) => reads.get(element) ?? 0;
      const styleReads = () => readsOf(sample) - readsOf(sample.parentElement!);
      const before = styleReads();
      around.style.fontFamily = "'Loaded Wide', sans-serif";
      await waitFor(() => expect(radarNames(canvasElement)).not.toEqual(first));
      await atRest(canvasElement);
      // Once for the change, and with each pass recharts takes to draw the new circle: 4 were counted, of two reads each. A loop has no end.
      await expect(styleReads()).toBeGreaterThan(before);
      await expect(styleReads() - before).toBeLessThanOrEqual(12);
      const settled = styleReads();
      await atRest(canvasElement);
      await expect(styleReads()).toBe(settled);

      around.style.fontFamily = 'sans-serif';
      await waitFor(() => expect(radarNames(canvasElement)).toEqual(first));

      await expect(disconnect.mock.contexts).not.toContain(observer);
      await press('Hide');
      await expect(disconnect.mock.contexts).toContain(observer);
    } finally {
      document.fonts.delete(wide);
      observe.mockRestore();
      disconnect.mockRestore();
      // eslint-disable-next-line test-flakiness/no-global-state-mutation -- the page's own, put back.
      window.getComputedStyle = realStyle;
    }
  },
};
