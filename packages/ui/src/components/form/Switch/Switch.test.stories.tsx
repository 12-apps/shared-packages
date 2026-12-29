import type { Meta, StoryObj } from '@storybook/react-vite';
import { Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import React from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Switch } from './Switch';

const meta: Meta<typeof Switch> = {
  title: 'Form/Switch/Tests',
  component: Switch,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
  },
  tags: ['autodocs', 'test', 'component:Switch'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The switch's control inside the element the caller named.
 *
 * On the web that element is MUI's switch root and the control is the hidden
 * `<input type="checkbox">` under it; on react-native-web the named element IS
 * the control, a pressable carrying `role="checkbox"` and `aria-checked`.
 * Reading it this way lets one story assert the same behaviour on both
 * renderers instead of one of them being skipped.
 */
const control = (root: HTMLElement): HTMLElement =>
  root.querySelector<HTMLElement>('input[type="checkbox"]') ?? root;


// ===== INTERACTION TESTS =====

export const BasicInteraction: Story = {
  name: '🧪 Basic Interaction Test',
  args: {
    dataTestId: 'basic-switch',
    onChange: fn(),
    onClick: fn(),
    onFocus: fn(),
    onBlur: fn(),
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    await step('Initial render verification', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await expect(switchElement).toBeInTheDocument();
      await expect(switchElement).not.toBeChecked();
    });

    await step('Click interaction', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await userEvent.click(switchElement);
      await expect(args.onChange).toHaveBeenCalledTimes(1);
      await expect(switchElement).toBeChecked();
    });

    await step('Second click to toggle off', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await userEvent.click(switchElement);
      await expect(args.onChange).toHaveBeenCalledTimes(2);
      await expect(switchElement).not.toBeChecked();
    });
  },
};

export const KeyboardInteraction: Story = {
  name: '⌨️ Keyboard Interaction Test',
  args: {
    dataTestId: 'keyboard-switch',
    label: 'Keyboard accessible switch',
    onChange: fn(),
    onFocus: fn(),
    onBlur: fn(),
    onClick: fn(),
  },
  play: async ({ canvasElement, step, args }) => {
    const canvas = within(canvasElement);

    await step('Focus with Tab key', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await userEvent.tab();
      await waitFor(() => expect(switchElement).toHaveFocus());
    });

    await step('Toggle with Space key', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await userEvent.keyboard(' ');
      await expect(args.onChange).toHaveBeenCalledTimes(1);
      await expect(switchElement).toBeChecked();
    });

    await step('Toggle again with Space key', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await userEvent.keyboard(' ');
      await expect(args.onChange).toHaveBeenCalledTimes(2);
      await expect(switchElement).not.toBeChecked();
    });
  },
};

const StateChangeComponent = () => {
  const [checked, setChecked] = React.useState(false);
  return (
    <Switch
      data-testid="stateful-switch"
      label="Stateful switch"
      checked={checked}
      onChange={(e) => setChecked(e.target.checked)}
    />
  );
};

export const StateChangeTest: Story = {
  name: '🔄 State Change Test',
  render: () => <StateChangeComponent />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify initial unchecked state', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await expect(switchElement).not.toBeChecked();
    });

    await step('Toggle to checked state', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await userEvent.click(switchElement);
      await waitFor(() => {
        expect(switchElement).toBeChecked();
      });
    });

    await step('Toggle back to unchecked state', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await userEvent.click(switchElement);
      await waitFor(() => {
        expect(switchElement).not.toBeChecked();
      });
    });
  },
};

// ===== ACCESSIBILITY TESTS =====

/**
 * Split out of `AccessibilityTest` so its other two steps — the `aria-label`
 * reaching the control, and the label text sitting beside it — keep running on
 * both renderers. `type="checkbox"` is the one thing only the DOM has.
 */
export const ControlTypeTest: Story = {
  // Asserts `type="checkbox"` on the control: only the DOM renderer has MUI's
  // hidden `<input>` to carry it.
  tags: ['native-skip'],
  name: '🏷️ Control Type Test',
  args: {
    dataTestId: 'typed-switch',
    label: 'Typed switch',
    onFocus: fn(),
    // Clicking the <label> below activates its associated control, which
    // also trips Storybook 9's implicit-action check for onClick.
    onClick: fn(),
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify role attributes', async () => {
      await expect(canvas.getByRole('checkbox')).toHaveAttribute('type', 'checkbox');
    });

    await step('Verify the label points at that input (FUT-1905)', async () => {
      // The words used to be a `<p>` beside the control: no `for`, no `id`, and
      // clicking them did nothing. In a real browser this step also proves the
      // toggle, which jsdom cannot claim on its own.
      const control = canvas.getByRole('checkbox');
      const label = canvas.getByText('Typed switch');

      await expect(label.tagName).toBe('LABEL');
      await expect(label).toHaveAttribute('for', control.getAttribute('id'));

      await userEvent.click(label);
      await waitFor(() => expect(control).toBeChecked());
    });
  },
};

export const AccessibilityTest: Story = {
  name: '♿ Accessibility Test',
  args: {
    dataTestId: 'accessible-switch',
    label: 'Accessible switch',
    description: 'This switch has proper accessibility attributes',
    'aria-label': 'Toggle notifications',
    'aria-describedby': 'switch-description',
    onChange: fn(),
    onFocus: fn(),
    onBlur: fn(),
    onClick: fn(),
  },
  parameters: {
    a11y: {
      element: '#storybook-root',
      config: {
        rules: [
          { id: 'color-contrast', enabled: true },
          { id: 'aria-required-attr', enabled: true },
          { id: 'aria-roles', enabled: true },
          { id: 'aria-valid-attr-value', enabled: true },
          { id: 'button-name', enabled: true },
          { id: 'duplicate-id', enabled: true },
          { id: 'label', enabled: true },
        ],
      },
    },
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify ARIA attributes', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await expect(switchElement).toBeInTheDocument();
      await expect(switchElement).toHaveAttribute('aria-label', 'Toggle notifications');
    });

    await step('Verify label association', async () => {
      // Renderer-agnostic on purpose: the web draws a real `<label for>`
      // (asserted in `ControlTypeTest`, which is DOM-only), while the native
      // half has no such element to point with.
      const labelText = canvas.getByText('Accessible switch');
      await expect(labelText).toBeInTheDocument();

      const switchElement = canvas.getByRole('checkbox');
      await expect(switchElement).toBeInTheDocument();
    });
  },
};

export const FocusManagement: Story = {
  name: '🎯 Focus Management Test',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Switch data-testid="first-switch" label="First switch" />
      <Switch data-testid="second-switch" label="Second switch" />
      <Switch data-testid="third-switch" label="Third switch" />
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Tab through switches', async () => {
      const firstSwitch = control(canvas.getByTestId('first-switch'));
      const secondSwitch = control(canvas.getByTestId('second-switch'));
      const thirdSwitch = control(canvas.getByTestId('third-switch'));

      // Focus first switch
      await userEvent.tab();
      await waitFor(() => expect(firstSwitch).toHaveFocus());

      // Tab to second switch
      await userEvent.tab();
      await waitFor(() => expect(secondSwitch).toHaveFocus());

      // Tab to third switch
      await userEvent.tab();
      await waitFor(() => expect(thirdSwitch).toHaveFocus());
    });

    await step('Tab navigation backward', async () => {
      const secondSwitch = control(canvas.getByTestId('second-switch'));

      await userEvent.tab({ shift: true });
      await waitFor(() => expect(secondSwitch).toHaveFocus());
    });
  },
};

// ===== VISUAL TESTS =====

export const VisualStates: Story = {
  // `toBeDisabled()` reads the `disabled` ATTRIBUTE, which only a form element
  // can carry; the native control is a pressable with `aria-disabled`.
  tags: ['native-skip'],
  name: '👁️ Visual States Test',
  render: () => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, 1fr)',
        gap: '24px',
        padding: '16px',
      }}
    >
      <Switch data-testid="default-switch" label="Default state" checked={false} />
      <Switch data-testid="checked-switch" label="Checked state" checked={true} />
      <Switch data-testid="disabled-switch" label="Disabled state" disabled />
      <Switch data-testid="error-switch" label="Error state" error helperText="This is required" />
      <Switch data-testid="loading-switch" label="Loading state" loading checked={true} />
      <Switch data-testid="glow-switch" label="Glow effect" glow checked={true} />
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify default state appearance', async () => {
      const switchElement = control(canvas.getByTestId('default-switch'));
      await expect(switchElement).not.toBeChecked();
      await expect(switchElement).not.toBeDisabled();
    });

    await step('Verify disabled state', async () => {
      const switchElement = control(canvas.getByTestId('disabled-switch'));
      await expect(switchElement).toBeDisabled();
    });

    await step('Verify error state display', async () => {
      const errorText = canvas.getByText('This is required');
      await expect(errorText).toBeInTheDocument();
    });

    await step('Verify loading state (disabled interaction)', async () => {
      const switchElement = control(canvas.getByTestId('loading-switch'));
      await expect(switchElement).toBeDisabled();
    });
  },
};

export const ResponsiveDesign: Story = {
  name: '📱 Responsive Design Test',
  args: {
    label: 'Responsive switch',
    description: 'This switch adapts to different screen sizes',
    onChange: fn(),
    onFocus: fn(),
    onBlur: fn(),
    onClick: fn(),
  },
  parameters: {
    viewport: {
      options: {
        mobile: {
          name: 'Mobile',
          styles: { width: '375px', height: '667px' },
          type: 'mobile',
        },
        tablet: {
          name: 'Tablet',
          styles: { width: '768px', height: '1024px' },
          type: 'tablet',
        },
        desktop: {
          name: 'Desktop',
          styles: { width: '1920px', height: '1080px' },
          type: 'desktop',
        },
      },
    },
    chromatic: {
      viewports: [375, 768, 1920],
      delay: 300,
    },
  },
  globals: { viewport: { value: 'mobile', isRotated: false } },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify responsive layout', async () => {
      const switchElement = canvas.getByRole('checkbox');
      await expect(switchElement).toBeInTheDocument();

      // Component should be visible and functional at all sizes
      await userEvent.click(switchElement);
      await expect(switchElement).toBeChecked();
    });
  },
};

// ===== VARIANT TESTS =====

export const VariantTests: Story = {
  name: '🎨 Variant Tests',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {(['default', 'ios', 'android', 'material', 'label'] as const).map((variant) => (
        <div key={variant}>
          <h6 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 600 }}>
            {variant.charAt(0).toUpperCase() + variant.slice(1)} Variant
          </h6>
          <Switch
            data-testid={`${variant}-variant`}
            variant={variant}
            label={`${variant} style`}
            onText={variant === 'label' ? 'ON' : undefined}
            offText={variant === 'label' ? 'OFF' : undefined}
            defaultChecked={true}
          />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify all variants render', async () => {
      const variants = ['default', 'ios', 'android', 'material', 'label'] as const;
      for (const variant of variants) {
        const switchElement = control(canvas.getByTestId(`${variant}-variant`));
        await expect(switchElement).toBeInTheDocument();
        await expect(switchElement).toBeChecked();
      }
    });

    await step('Test interaction with each variant', async () => {
      const variants = ['default', 'ios', 'android', 'material', 'label'] as const;
      for (const variant of variants) {
        const switchElement = control(canvas.getByTestId(`${variant}-variant`));
        await userEvent.click(switchElement);
        await expect(switchElement).not.toBeChecked();
        await userEvent.click(switchElement);
        await expect(switchElement).toBeChecked();
      }
    });
  },
};

// ===== EDGE CASES TESTS =====

export const EdgeCases: Story = {
  name: '🔧 Edge Cases Test',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <Switch
        data-testid="very-long-label"
        label="This is an extremely long label that should wrap properly and not break the layout even when the text becomes very lengthy and extends beyond normal boundaries"
        description="This is also a very long description that tests how the component handles extensive text content and maintains proper spacing and alignment"
      />
      <Switch data-testid="no-label" checked={true} />
      <Switch
        data-testid="custom-size"
        label="Custom dimensions"
        trackWidth={100}
        trackHeight={50}
      />
      <Switch
        data-testid="with-icons"
        label="With icons"
        onIcon={<Sun size={16} />}
        offIcon={<Moon size={16} />}
        checked={true}
      />
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Verify long text handling', async () => {
      const longLabelSwitch = canvas.getByTestId('very-long-label');
      await expect(longLabelSwitch).toBeInTheDocument();

      const switchInput = control(longLabelSwitch);
      await userEvent.click(switchInput);
      await expect(switchInput).toBeChecked();
    });

    await step('Verify switch without label', async () => {
      const noLabelSwitch = control(canvas.getByTestId('no-label'));
      await expect(noLabelSwitch).toBeInTheDocument();
      await expect(noLabelSwitch).toBeChecked();
    });

    await step('Verify custom size switch', async () => {
      const customSizeSwitch = control(canvas.getByTestId('custom-size'));
      await expect(customSizeSwitch).toBeInTheDocument();
      await userEvent.click(customSizeSwitch);
      await expect(customSizeSwitch).toBeChecked();
    });

    await step('Verify switch with icons', async () => {
      const iconSwitch = control(canvas.getByTestId('with-icons'));
      await expect(iconSwitch).toBeInTheDocument();
      await expect(iconSwitch).toBeChecked();
    });
  },
};

// ===== PERFORMANCE TEST =====

export const PerformanceTest: Story = {
  name: '⚡ Performance Test',
  render: () => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(10, 1fr)',
        gap: '8px',
        padding: '16px',
      }}
    >
      {Array.from({ length: 100 }, (_, i) => (
        <Switch key={i} data-testid={`perf-switch-${i}`} size="sm" checked={i % 2 === 0} />
      ))}
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Measure render time for multiple switches', async () => {
      const startTime = window.performance.now();
      const switches = canvas.getAllByRole('checkbox');
      const endTime = window.performance.now();

      const renderTime = endTime - startTime;
      // Use expect for assertions rather than console.log
      await expect(switches).toHaveLength(100);
      await expect(renderTime).toBeLessThan(1000);
    });

    await step('Test rapid interactions', async () => {
      const firstSwitch = control(canvas.getByTestId('perf-switch-0'));

      // Rapid clicking should not cause issues
      for (let i = 0; i < 5; i++) {
        await userEvent.click(firstSwitch);
        await new Promise((resolve) => window.setTimeout(resolve, 10));
      }

      await expect(firstSwitch).toBeChecked();
    });
  },
};

// ===== INTEGRATION TEST =====

const IntegrationTestComponent = () => {
  const [settings, setSettings] = React.useState({
    notifications: true,
    darkMode: false,
    soundEnabled: true,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <h6 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>Settings Panel</h6>
      <Switch
        data-testid="notifications-switch"
        label="Enable Notifications"
        description={`Notifications are currently ${settings.notifications ? 'enabled' : 'disabled'}`}
        checked={settings.notifications}
        onChange={(e) => setSettings((prev) => ({ ...prev, notifications: e.target.checked }))}
        onIcon={<Volume2 size={14} />}
        offIcon={<VolumeX size={14} />}
      />
      <Switch
        data-testid="darkmode-switch"
        label="Dark Mode"
        description={`Theme: ${settings.darkMode ? 'Dark' : 'Light'}`}
        checked={settings.darkMode}
        onChange={(e) => setSettings((prev) => ({ ...prev, darkMode: e.target.checked }))}
        onIcon={<Moon size={14} />}
        offIcon={<Sun size={14} />}
        variant="ios"
      />
      <Switch
        data-testid="sound-switch"
        label="Sound Effects"
        disabled={!settings.notifications}
        description={
          settings.notifications ? 'Sound effects for notifications' : 'Enable notifications first'
        }
        checked={settings.soundEnabled}
        onChange={(e) => setSettings((prev) => ({ ...prev, soundEnabled: e.target.checked }))}
      />
      <p style={{ margin: 0, fontSize: '14px', color: '#666' }}>
        Settings: Notifications: {settings.notifications ? 'ON' : 'OFF'}, Dark Mode:{' '}
        {settings.darkMode ? 'ON' : 'OFF'}, Sound: {settings.soundEnabled ? 'ON' : 'OFF'}
      </p>
    </div>
  );
};

export const IntegrationTest: Story = {
  // Same `toBeDisabled()` read as the visual-states story above.
  tags: ['native-skip'],
  name: '🔗 Integration Test',
  render: () => <IntegrationTestComponent />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);

    await step('Test interdependent switches', async () => {
      const notificationsSwitch = control(canvas.getByTestId('notifications-switch'));
      const soundSwitch = control(canvas.getByTestId('sound-switch'));

      // Initially notifications should be enabled and sound switch available
      await expect(notificationsSwitch).toBeChecked();
      await expect(soundSwitch).not.toBeDisabled();

      // Disable notifications
      await userEvent.click(notificationsSwitch);
      await waitFor(() => {
        expect(soundSwitch).toBeDisabled();
      });

      // Re-enable notifications
      await userEvent.click(notificationsSwitch);
      await waitFor(() => {
        expect(soundSwitch).not.toBeDisabled();
      });
    });

    await step('Test dark mode toggle', async () => {
      const darkModeSwitch = control(canvas.getByTestId('darkmode-switch'));
      const statusText = canvas.getByText(/Theme:/);

      await expect(statusText).toHaveTextContent('Theme: Light');

      await userEvent.click(darkModeSwitch);
      await waitFor(() => {
        expect(statusText).toHaveTextContent('Theme: Dark');
      });
    });
  },
};

// ===== TOUCH AREA =====

const TAP_ROW = 30;

/** A press where a finger lands, this far below the middle of the drawn switch: on whatever the browser finds there. */
const pressBelowMiddle = async (input: HTMLElement, below: number) => {
  const box = (input.closest('.MuiSwitch-root') as HTMLElement).getBoundingClientRect();
  const coords = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 + below };
  const target = document.elementFromPoint(coords.clientX, coords.clientY) as Element;
  await userEvent.pointer([{ keys: '[MouseLeft]', target, coords }]);
};

/** Two rows closer together than the touch area is tall, then one that asks for none. */
export const TapSizeTest: Story = {
  // Real hit testing of the web's area; the native twin reaches through `hitSlop`, which react-native-web ignores.
  tags: ['native-skip'],
  name: '👆 Tap Size Test',
  render: () => (
    <div style={{ width: 240, padding: 24 }}>
      {[44, 44, undefined].map((tapSize, index) => (
        <div key={index} data-testid={`tap-row-${index}`} style={{ height: TAP_ROW, display: 'flex', alignItems: 'center' }}>
          <Switch tapSize={tapSize} dataTestId={`tap-${index}`} inputProps={{ 'aria-label': `Row ${index}` }} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const input = (index: number) => canvas.getByRole('checkbox', { name: `Row ${index}` });
    const drawn = (index: number) => canvas.getByTestId(`tap-${index}`).closest('.MuiSwitch-root') as HTMLElement;

    // The larger area starts when its file arrives.
    await canvas.findByTestId('tap-0-tap-area');

    await step('The area is at least 44px and the drawing and the row are the same', async () => {
      const area = (canvas.getByTestId('tap-0-tap-area').querySelector('rect') as SVGRectElement).getBoundingClientRect();
      await expect(area.width).toBeGreaterThanOrEqual(44);
      await expect(area.height).toBeGreaterThanOrEqual(44);
      for (const side of ['width', 'height', 'left'] as const) {
        await expect(drawn(0).getBoundingClientRect()[side]).toBe(drawn(2).getBoundingClientRect()[side]);
      }
      await expect(canvas.getByTestId('tap-row-0').getBoundingClientRect().height).toBe(TAP_ROW);
    });

    await step('A press beside the drawn switch toggles it', async () => {
      await pressBelowMiddle(input(0), -20);
      await expect(input(0)).toBeChecked();
      await expect(input(1)).not.toBeChecked();
    });

    await step('Between two rows, the nearer switch answers', async () => {
      await pressBelowMiddle(input(0), TAP_ROW / 2 - 1);
      await expect(input(0)).not.toBeChecked();
      await expect(input(1)).not.toBeChecked();
      await pressBelowMiddle(input(0), TAP_ROW / 2 + 1);
      await expect(input(0)).not.toBeChecked();
      await expect(input(1)).toBeChecked();
    });

    await step('The edge of the drawing its input does not cover is not dead', async () => {
      await pressBelowMiddle(input(1), 12);
      await expect(input(1)).not.toBeChecked();
    });
  },
};

const LIST_ROW = 36;
const ROW_END = { height: LIST_ROW, display: 'flex', alignItems: 'center', justifyContent: 'flex-end' } as const;
const COVER = { ...ROW_END, top: 0, zIndex: 2, background: 'Canvas' } as const;

const TapRows: React.FC<{ list: string; count: number; tapSize?: number }> = ({ list, count, tapSize }) => (
  <>
    {Array.from({ length: count }, (_, index) => (
      <div key={index} style={ROW_END}>
        <Switch size="xs" tapSize={tapSize} inputProps={{ 'aria-label': `${list} ${index}` }} />
      </div>
    ))}
  </>
);

/** A header as wide as the rows, with a margin beside both: there the area of a hidden switch is not covered. */
const BesideHeader: React.FC<{ id: string; size: 'xs' | 'sm'; side: 'left' | 'right'; on: boolean }> = ({ id, size, side, on }) => (
  <div data-testid={`beside ${id}`} style={{ overflow: 'auto', height: 100, padding: '0 24px' }}>
    <div data-testid={`header ${id}`} style={{ ...COVER, position: 'sticky' }} />
    {Array.from({ length: 5 }, (_, index) => (
      <div key={index} style={{ ...ROW_END, justifyContent: side === 'left' ? 'flex-start' : 'flex-end' }}>
        <Switch size={size} tapSize={44} defaultChecked={on} inputProps={{ 'aria-label': `Beside ${id} ${index}` }} />
      </div>
    ))}
  </div>
);

const BESIDE = (['xs', 'sm'] as const).flatMap((size) =>
  (['left', 'right'] as const).flatMap((side) =>
    [false, true].map((on) => ({ id: `${size} ${side} ${on ? 'on' : 'off'}`, size, side, on })),
  ),
);

/** Rows shorter than the area inside something that scrolls, under a sticky header and under a panel. */
export const TapSizeInListsTest: Story = {
  tags: ['native-skip'],
  name: '👆 Tap Size In Lists Test',
  render: () => (
    <div style={{ width: 240, padding: 24, display: 'grid', gap: 24 }}>
      <div data-testid="fits" style={{ overflow: 'auto' }}>
        <TapRows list="Fits" count={3} tapSize={44} />
      </div>
      <div data-testid="scrolls" style={{ overflow: 'auto', height: 120 }}>
        <div style={{ ...COVER, position: 'sticky' }}>
          <Switch size="xs" tapSize={44} inputProps={{ 'aria-label': 'Header' }} />
        </div>
        <TapRows list="Under header" count={6} tapSize={44} />
      </div>
      <div style={{ position: 'relative' }}>
        <TapRows list="Under panel" count={3} tapSize={44} />
        <div style={{ ...COVER, position: 'absolute', width: '100%', height: LIST_ROW * 2 }}>
          <Switch size="xs" tapSize={44} inputProps={{ 'aria-label': 'Panel' }} />
        </div>
      </div>
      {BESIDE.map((set) => <BesideHeader key={set.id} {...set} />)}
    </div>
  ),
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const input = (name: string) => canvas.getByRole<HTMLInputElement>('checkbox', { name });

    // The larger area starts when its file arrives, for every switch at once.
    await canvas.findAllByTestId('switch-tap-area');

    await step('The area at the edge of a list does not make it scroll', async () => {
      const list = canvas.getByTestId('fits');
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the box has a fixed 240px width and 36px rows.
      await expect(list.scrollHeight).toBe(LIST_ROW * 3);
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the box has a fixed 240px width.
      await expect(list.scrollWidth).toBe(list.clientWidth);
      await expect(list.clientHeight).toBe(LIST_ROW * 3);
    });

    await step('A press on a sticky header never reaches the row it hides', async () => {
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the box has a fixed height of its own.
      canvas.getByTestId('scrolls').scrollTop = 20;
      await pressBelowMiddle(input('Header'), 15);
      await expect(input('Header')).toBeChecked();
      await expect(input('Under header 0')).not.toBeChecked();
    });

    await step('A press on a panel never reaches the rows behind it', async () => {
      await pressBelowMiddle(input('Panel'), -17);
      await expect(input('Panel')).toBeChecked();
      await expect(input('Under panel 0')).not.toBeChecked();
    });

    await step('A press beside a sticky header never reaches the row it hides', async () => {
      for (const { id, side, on } of BESIDE) {
        const list = canvas.getByTestId(`beside ${id}`);
        // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the box has a fixed height of its own.
        list.scrollTop = 28;
        const header = canvas.getByTestId(`header ${id}`).getBoundingClientRect();
        const hidden = input(`Beside ${id} 0`);
        for (const out of [0.5, 1, 2, 3, 4, 5]) {
          for (const clientY of [header.top + 4, header.top + 16, header.bottom - 4]) {
            const coords = { clientX: side === 'left' ? header.left - out : header.right + out, clientY };
            const target = document.elementFromPoint(coords.clientX, coords.clientY) as Element;
            await userEvent.pointer([{ keys: '[MouseLeft]', target, coords }]);
            await expect(hidden.checked).toBe(on);
          }
        }
      }
    });
  },
};
