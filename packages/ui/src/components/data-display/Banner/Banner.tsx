import CheckCircle from '@mui/icons-material/CheckCircle';
import Close from '@mui/icons-material/Close';
import Error from '@mui/icons-material/Error';
import Info from '@mui/icons-material/Info';
import Warning from '@mui/icons-material/Warning';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { BANNER_CHILDREN_CLASS, BANNER_TINT_S, bannerInk, bannerPartStyles, bannerPointerStates, bannerWash, fadeInSlide, getVariantColor } from './Banner.styles';
import { FOCUS } from '../Alert/Alert.metrics';
import { BANNER_ACTION_FONT_SIZE, BANNER_CONTROL_MIN, bannerAnnouncement, bannerTestId } from './Banner.metrics';
import type { BannerProps, BannerVariant } from './Banner.types';
import { OnPageTheme } from '../../../provider/PageTheme';
import { themeContrast } from '../../../tokens/contrast';
import { tintOf } from '../../../tokens/declared-role';
import { inkOver } from '../../../tokens/ink-over';
import { onGrounds } from '../../../tokens/palette-role';
import { rem } from '../../../tokens/relative';



const StyledBanner = styled(Box, {
  shouldForwardProp: (prop) => !['variant', 'sticky', 'fullWidth', 'ringColor'].includes(prop as string),
})<{
  variant: BannerVariant;
  sticky: boolean;
  fullWidth: boolean;
  /** The focus ring lies outside the banner, so its colour is the one of what is around it. */
  ringColor: string;
}>(({ theme, variant, sticky, fullWidth, ringColor }) => {

  const colorPalette = getVariantColor(theme, variant);

  return {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1.5),
    padding: theme.spacing(1.5, 2),
    borderRadius: theme.spacing(1),
    backgroundColor: bannerWash(theme, variant),
    border: `1px solid ${alpha(colorPalette.main, 0.2)}`,
    color: bannerInk(theme, tintOf(colorPalette)),
    position: sticky ? 'sticky' : 'relative',
    top: sticky ? 0 : 'auto',
    zIndex: sticky ? theme.zIndex.appBar : 'auto',
    width: fullWidth ? '100vw' : '100%',
    marginLeft: fullWidth ? '50%' : 0,
    transform: fullWidth ? 'translateX(-50%)' : 'none',
    animation: `${fadeInSlide(theme)} 0.3s ease-out`,
    transition: `all 0.3s cubic-bezier(0.4, 0, 0.2, 1), box-shadow ${BANNER_TINT_S}s cubic-bezier(0.4, 0, 0.2, 1)`,

    ...bannerPointerStates(theme),

    // Focus: `:focus-visible`, not `:focus-within`.
    //
    // The banner carries `tabIndex={0}`, so a MOUSE CLICK focused it and
    // painted this ring — a keyboard affordance answering a pointer, which is
    // what made clicking one look like an error state. `:focus-visible` is the
    // browser's own answer to whether the focus came from the keyboard: the
    // ring stays for whoever tabs here and never fires on a click. Same defect
    // and same fix as `Alert`, which is the sibling surface (FUT-1458).
    '&:focus-visible': {
      outline: `${rem(theme, FOCUS.ringWidth)} solid ${alpha(ringColor, FOCUS.ringAlpha)}`,
      outlineOffset: rem(theme, FOCUS.offset),
    },

    ...bannerPartStyles(theme, colorPalette),

    // Responsive layout
    [theme.breakpoints.down('sm')]: {
      flexDirection: 'column',
      alignItems: 'stretch',
      gap: theme.spacing(1),
      
      // The sentence, then the actions, then the X (FUT-6973): the icon rides
      // with the sentence in `.banner-main`, and the trailing row keeps its
      // DOM order — actions first, the X at the row's far end. No `order`
      // anywhere: an `order` on one part and not its siblings is what put the
      // X before the sentence on a phone.
      '.banner-trailing': {
        justifyContent: 'space-between',
      },

      // The actions may shrink (the base rule holds them at `flexShrink: 0`
      // for the one-row layout), so they wrap inside a phone's width instead
      // of pushing the X off screen.
      '.banner-actions': {
        justifyContent: 'flex-start',
        flexWrap: 'wrap',
        flex: '1 1 auto',
        minWidth: 0,
        marginLeft: 0,
      },
    },

    // Glass effect variant (optional enhancement)
    '&.banner-glass': {
      backgroundColor: bannerWash(theme, variant, 'banner-glass'),
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
      color: onGrounds(theme).palette.text.primary,
      
      '.banner-icon': {
        color: colorPalette.main,
      },
    },
  };
});

const getVariantIcon = (variant: BannerVariant) => {
  const iconMap: Record<BannerVariant, React.ReactNode> = {
    info: <Info />,
    success: <CheckCircle />,
    warning: <Warning />,
    critical: <Error />,
  };
  return iconMap[variant];
};

type BannerAction = NonNullable<BannerProps['actions']>[number];

const testIdFor = bannerTestId;

// Resolves the banner's palette once, rather than per property as the inline
// version did — getVariantColor was being called nine times to build one button.
const buildActionSx = (
  theme: Theme,
  variant: BannerVariant,
  actionVariant: BannerAction['variant'],
) => {
  const palette = getVariantColor(theme, variant);

  return {
    minWidth: 'auto',
    // The 40px tap minimum (FUT-6973): MUI's small button is 30.75px tall.
    minHeight: rem(theme, BANNER_CONTROL_MIN),
    px: 1.5,
    py: 0.5,
    fontSize: rem(theme, BANNER_ACTION_FONT_SIZE),
    fontWeight: 500,
    // Drawn as the caller wrote it (FUT-6973): MUI uppercases a button label.
    textTransform: 'none',
    borderRadius: 1,

    ...(actionVariant === 'primary' && {
      backgroundColor: palette.main,
      // The ink that reads best on each fill (FUT-4519): `getContrastText`
      // keeps white wherever it clears 3:1, and white on the info blue is
      // 3.86:1. The fills stay the variant's hues; the label is chosen per
      // fill, so the hover declares its own.
      color: inkOver([palette.main], theme.palette.getContrastText(palette.main), themeContrast(theme).text),

      // Colour only. The banner itself moves nothing under a pointer, and an
      // action that lifts inside one that does not is the inconsistency a
      // reader notices without being able to name it (FUT-1458).
      '&:hover': {
        backgroundColor: palette.dark || palette.main,
        color: inkOver([palette.dark || palette.main], theme.palette.getContrastText(palette.dark || palette.main), themeContrast(theme).text),
      },
    }),

    ...(actionVariant === 'secondary' && {
      borderColor: palette.main,
      // The banner's own ink, so the label steps with the words (`BANNER_WORDS`);
      // the outline keeps the hue.
      color: 'inherit',

      '&:hover': {
        backgroundColor: alpha(tintOf(palette), 0.1),
        borderColor: palette.main,
      },
    }),
  };
};

const BannerActionButton: React.FC<{
  action: BannerAction;
  variant: BannerVariant;
  dataTestId?: string;
}> = ({ action, variant, dataTestId }) => (
  <Button
    size="small"
    variant={action.variant === 'primary' ? 'contained' : 'outlined'}
    onClick={action.onClick}
    data-testid={testIdFor(dataTestId, 'action')}
    sx={(theme) => buildActionSx(theme, variant, action.variant)}
  >
    {action.label}
  </Button>
);

const BannerBody: React.FC<{
  displayIcon: React.ReactNode;
  title?: BannerProps['title'];
  description?: BannerProps['description'];
  dataTestId?: string;
  children?: React.ReactNode;
}> = ({ displayIcon, title, description, dataTestId, children }) => (
  <Box className="banner-main">
    {displayIcon && (
      <Box className="banner-icon" aria-hidden="true" data-testid={testIdFor(dataTestId, 'icon')}>
        {displayIcon}
      </Box>
    )}

    <Box className="banner-content">
      {title && (
        <Typography
          className="banner-title"
          variant="subtitle2"
          component="div"
          data-testid={testIdFor(dataTestId, 'title')}
        >
          {title}
        </Typography>
      )}
      {description && (
        <Typography
          className="banner-description"
          variant="body2"
          component="div"
          data-testid={testIdFor(dataTestId, 'message')}
        >
          {description}
        </Typography>
      )}
      {children && <Box className={BANNER_CHILDREN_CLASS}>{children}</Box>}
    </Box>
  </Box>
);

const BannerTrailing: React.FC<{
  actions?: BannerProps['actions'];
  variant: BannerVariant;
  dismissible: boolean;
  onDismissClick: () => void;
  dismissLabel: string;
  dataTestId?: string;
}> = ({ actions, variant, dismissible, onDismissClick, dismissLabel, dataTestId }) => (
  <Box className="banner-trailing" display="flex" alignItems="center" gap={1}>
    {actions && actions.length > 0 && (
      <Box className="banner-actions">
        {actions.map((action, index) => (
          <BannerActionButton
            key={index}
            action={action}
            variant={variant}
            dataTestId={dataTestId}
          />
        ))}
      </Box>
    )}

    {dismissible && (
      <IconButton
        className="banner-dismiss"
        size="small"
        onClick={onDismissClick}
        aria-label={dismissLabel}
        data-testid={testIdFor(dataTestId, 'close')}
        sx={(theme) => ({
          transition: 'all 0.2s ease',
          // The 40px tap minimum (FUT-6973): MUI's small icon button is 30px.
          width: rem(theme, BANNER_CONTROL_MIN),
          height: rem(theme, BANNER_CONTROL_MIN),
        })}
      >
        <Close fontSize="small" />
      </IconButton>
    )}
  </Box>
);

const BannerOnWash = React.forwardRef<HTMLDivElement, BannerProps & { ringColor: string }>(
  (
    {
      variant = 'info',
      title,
      description,
      icon,
      dismissible = false,
      dismissLabel,
      onDismiss,
      actions,
      sticky = false,
      fullWidth = false,
      className,
      children,
      'data-testid': rawTestId,
      dataTestId: camelTestId,
      testID,
      ringColor,
      ...props
    },
    ref,
  ) => {
    const dataTestId = rawTestId ?? camelTestId ?? testID ?? 'banner';
    const [visible, setVisible] = React.useState(true);

    const handleDismiss = React.useCallback(() => {
      setVisible(false);
      onDismiss?.();
    }, [onDismiss]);

    const displayIcon = icon || getVariantIcon(variant);

    const { role: ariaRole, live: ariaLive } = bannerAnnouncement(variant);

    if (!visible) {
      return null;
    }

    return (
      <StyledBanner
        ref={ref}
        variant={variant}
        sticky={sticky}
        fullWidth={fullWidth}
        ringColor={ringColor}
        className={className}
        role={ariaRole}
        aria-live={ariaLive}
        aria-atomic="true"
        tabIndex={0}
        data-testid={dataTestId}
        {...props}
      >
        <BannerBody
          displayIcon={displayIcon}
          title={title}
          description={description}
          dataTestId={dataTestId}
        >
          {children}
        </BannerBody>

        <BannerTrailing
          actions={actions}
          variant={variant}
          dismissible={dismissible}
          onDismissClick={handleDismiss}
          dismissLabel={dismissLabel}
          dataTestId={dataTestId}
        />
      </StyledBanner>
    );
  },
);

BannerOnWash.displayName = 'BannerOnWash';

/** The banner's wash lets through what is behind it, and what it holds is drawn on the two together. */
export const Banner = React.forwardRef<HTMLDivElement, BannerProps>((props, ref) => {
  const theme = useTheme();
  const { variant = 'info', className } = props;
  return (
    <OnPageTheme paper={false} fill={bannerWash(theme, variant, className)}>
      <BannerOnWash ref={ref} {...props} ringColor={getVariantColor(theme, variant).main} />
    </OnPageTheme>
  );
});

Banner.displayName = 'Banner';
