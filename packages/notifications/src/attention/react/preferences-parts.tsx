/**
 * The pieces the settings panel and the compact control share: a channel's
 * choices, a hint line and an action button — the design system's
 * `RadioGroup`, `Text` and `Button`, configured once.
 */
import type { JSX } from 'react';

import { Button } from '@12-apps/ui/form/Button';
import { RadioGroup } from '@12-apps/ui/form/RadioGroup';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Text } from '@12-apps/ui/typography/Text';

import type { AttentionChannelLevel } from '../core';

import { inheritedTracking } from './inherited-tracking';
import type { AttentionChannelMessages } from './messages';

const LEVELS: readonly AttentionChannelLevel[] = ['off', 'late', 'all'];

/** What the host knows about push on this device. */
export interface AttentionPushState {
  /** The browser can receive push here at all (an iPhone needs the app on its Home Screen). */
  readonly available: boolean;
  /** This device is subscribed. */
  readonly enabled: boolean;
  /** Ask for permission and subscribe — from a tap, never on its own. */
  readonly enable: () => void;
  /** Send this device a test notification. */
  readonly test?: () => void;
}

type ChannelName = 'sound' | 'vibration' | 'push';

interface ChoicesProps {
  readonly channel: ChannelName;
  readonly words: AttentionChannelMessages;
  readonly value: AttentionChannelLevel;
  readonly onChange: (level: AttentionChannelLevel) => void;
  readonly disabled: boolean;
  readonly compact: boolean;
}

/** One of the compact control's three parts: a third of the track, 36px tall. */
const SEGMENT = {
  flex: 1,
  minWidth: 0,
  minHeight: 'px(36)',
  px: 0.5,
  justify: 'center',
  direction: 'column',
  bordered: true,
  borderWidth: 0,
  radius: '1.5x',
  focusRing: { width: 2, color: 'primary', offset: 1 },
} as const;

/** The chosen level is written in the page's own colour, one this device cannot take in the theme's disabled ink. */
function segmentInk(pressed: boolean, off: boolean): 'inverseDefault' | 'disabled' | 'main' {
  if (off) return 'disabled';
  return pressed ? 'inverseDefault' : 'main';
}

/** A level's whole name: what a reader hears, and a browser's tooltip where its short one is cut (a device has none). */
const spelledOut = (name: string): object => ({ 'aria-label': name, title: name });

/**
 * The compact control's levels: three segments on one line, the chosen one
 * inverted — a third of the height three stacked radios took in a popover.
 * A group of pressed/unpressed buttons, so each is announced with its state.
 */
function Segments({ channel, words, value, onChange, disabled }: Omit<ChoicesProps, 'compact'>): JSX.Element {
  const labels = words.shortLevels ?? words.levels;
  return (
    <Box
      role="group"
      aria-label={words.shortTitle}
      data-testid={`attention-quick-${channel}`}
      direction="row"
      p={0.25}
      gap={0.25}
      bordered
      radius="2x"
    >
      {LEVELS.map((level) => {
        const pressed = value === level;
        const off = disabled && level !== 'off';
        return (
          <BoxButton
            key={level}
            type="button"
            aria-pressed={pressed}
            {...spelledOut(words.levels[level])}
            disabled={off}
            onClick={() => onChange(level)}
            {...SEGMENT}
            bg={pressed ? 'inverse' : 'transparent'}
            cursor={off ? 'default' : 'pointer'}
          >
            <Text size={13} weight="semibold" tracking={0} truncate align="center" ink={segmentInk(pressed, off)}>
              {labels[level]}
            </Text>
          </BoxButton>
        );
      })}
    </Box>
  );
}

/** The name a browser's radios share, which makes them one choice; a device has no such name, and its group is the choice. */
const grouped = (channel: ChannelName): object => ({ name: `attention-${channel}` });

export function Choices({ channel, words, value, onChange, disabled, compact }: ChoicesProps): JSX.Element {
  if (compact) {
    return <Segments channel={channel} words={words} value={value} onChange={onChange} disabled={disabled} />;
  }
  // Each level a tinted tile, the hint tight under its label, faded whole when the device cannot honour it.
  return (
    <RadioGroup
      variant="tiles"
      {...grouped(channel)}
      aria-label={words.title}
      value={value}
      color="neutral"
      size="md"
      showDescriptions
      onChange={(event) => onChange(event.target.value as AttentionChannelLevel)}
      options={LEVELS.map((level) => ({
        value: level,
        label: words.levels[level],
        description: words.hints[level],
        disabled: disabled && level !== 'off',
      }))}
    />
  );
}

export function Hint({
  children,
  tone = 'secondary',
}: {
  readonly children: string;
  readonly tone?: 'secondary' | 'warning';
}): JSX.Element {
  return (
    <Box component="p" m={0} direction="column">
      <Text
        size={13}
        lineHeight={1.4}
        tracking={inheritedTracking(13)}
        // A warning in the darker amber the boards use for words, not the fill.
        {...(tone === 'warning' ? { color: 'warning', ink: 'deep' } : { color: 'secondary' })}
      >
        {children}
      </Text>
    </Box>
  );
}

export function Action({
  children,
  onClick,
  solid = false,
}: {
  readonly children: string;
  readonly onClick: () => void;
  readonly solid?: boolean;
}): JSX.Element {
  return (
    <Box direction="row">
      <Button
        variant={solid ? 'solid' : 'outline'}
        color="neutral"
        size="sm"
        onClick={onClick}
        // The board's 44px controls: a full touch target on a phone.
        minTapHeight="px(44)"
        labelSize={13}
        paddingX={solid ? 10 : 9}
        {...(solid ? {} : { borderColor: 'divider' as const })}
      >
        {children}
      </Button>
    </Box>
  );
}
