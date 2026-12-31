import CheckCircle from '@mui/icons-material/CheckCircle';
import Close from '@mui/icons-material/Close';
import Error from '@mui/icons-material/Error';
import Info from '@mui/icons-material/Info';
import Warning from '@mui/icons-material/Warning';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { BANNER_TINT_S, bannerPartStyles, bannerPointerStates, fadeInSlide, getVariantColor } from './Banner.styles';
import { FOCUS } from '../Alert/Alert.metrics';
import { BANNER_ACTION_FONT_SIZE, BANNER_CONTROL_MIN, bannerAnnouncement, bannerTestId } from './Banner.metrics';
import type { BannerProps, BannerVariant } from './Banner.types';
import { bannerNotice, labelOnNotice, type Notice, solidOnNotice } from '../../../tokens/notice';
import { rem } from '../../../tokens/relative';
import { OnPage } from '../../../platform/on-page';
import { plainButtonStates, plainIconPress } from '../../form/Button/Button.styles';



const StyledBanner = styled(Box, {
  shouldForwardProp: (prop) => !['notice', 'sticky', 'fullWidth'].includes(prop as string),
})<{
  notice: Notice;
  sticky: boolean;
  fullWidth: boolean;
}>(({ theme, notice, sticky, fullWidth }) => {
  return {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1.5),
    padding: theme.spacing(1.5, 2),
    borderRadius: theme.spacing(1),
    backgroundColor: notice.ground,
    border: `1px solid ${notice.edge}`,
    position: sticky ? 'sticky' : 'relative',
    top: sticky ? 0 : 'auto',
    zIndex: sticky ? theme.zIndex.appBar : 'auto',
    width: fullWidth ? '100vw' : '100%',
    marginLeft: fullWidth ? '50%' : 0,
    transform: fullWidth ? 'translateX(-50%)' : 'none',
    animation: `${fadeInSlide(theme)} 0.3s ease-out`,
    transition: `all 0.3s cubic-bezier(0.4, 0, 0.2, 1), box-shadow ${BANNER_TINT_S}s cubic-bezier(0.4, 0, 0.2, 1)`,

    ...bannerPointerStates(notice),

    // Focus: `:focus-visible`, not `:focus-within`.
    //
    // The banner carries `tabIndex={0}`, so a MOUSE CLICK focused it and
    // painted this ring — a keyboard affordance answering a pointer, which is
    // what made clicking one look like an error state. `:focus-visible` is the
    // browser's own answer to whether the focus came from the keyboard: the
    // ring stays for whoever tabs here and never fires on a click. Same defect
    // and same fix as `Alert`, which is the sibling surface (FUT-1458).
    '&:focus-visible': {
      outline: `${rem(theme, FOCUS.ringWidth)} solid ${notice.ring}`,
      outlineOffset: rem(theme, FOCUS.offset),
    },

    ...bannerPartStyles(theme, notice),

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

    // Glass effect variant (optional enhancement): its colours are the notice's.
    '&.banner-glass': {
      backdropFilter: `blur(${rem(theme, 20)})`,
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

/** The colours of an action: the solid pair of the role, the banner's own words in an outline, or, with no `variant` named, the brand's outline. */
const actionPaint = (theme: Theme, variant: BannerVariant, notice: Notice, actionVariant: BannerAction['variant']) => {
  if (actionVariant === 'primary') {
    const { fill, ink, hover } = solidOnNotice(theme, getVariantColor(theme, variant));
    // Colour only. The banner itself moves nothing under a pointer, and an
    // action that lifts inside one that does not is the inconsistency a
    // reader notices without being able to name it (FUT-1458).
    return { backgroundColor: fill, color: ink, '&:hover': { backgroundColor: hover }, ...plainButtonStates(theme, 'solid', { backgroundColor: fill, color: ink }) };
  }
  if (actionVariant === 'secondary') {
    const edge = notice.inks.hover.mark;
    // The banner's own words, whose ink follows each of its states; under its own wash, the one held there.
    return {
      borderColor: edge,
      color: 'inherit',
      '&:hover': { color: notice.inks.hover.control, backgroundColor: notice.controlWash, borderColor: edge },
      ...plainButtonStates(theme, 'outline', { backgroundColor: 'transparent', color: 'inherit' }),
    };
  }
  const { ink, wash, border } = labelOnNotice(theme, theme.palette.primary.main, notice);
  return { borderColor: border, color: ink, '&:hover': { backgroundColor: wash }, ...plainButtonStates(theme, 'outline', { backgroundColor: 'transparent', color: ink }) };
};

const BannerActionButton: React.FC<{
  action: BannerAction;
  variant: BannerVariant;
  notice: Notice;
  dataTestId?: string;
}> = ({ action, variant, notice, dataTestId }) => (
  <Button
    size="small"
    variant={action.variant === 'primary' ? 'contained' : 'outlined'}
    disableFocusRipple
    onClick={action.onClick}
    data-testid={testIdFor(dataTestId, 'action')}
    sx={(theme) => ({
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
      ...actionPaint(theme, variant, notice, action.variant),
    })}
  >
    {action.label}
  </Button>
);

const BannerBody: React.FC<{
  displayIcon: React.ReactNode;
  title?: BannerProps['title'];
  description?: BannerProps['description'];
  dataTestId?: string;
  notice: Notice;
  children?: React.ReactNode;
}> = ({ displayIcon, title, description, dataTestId, notice, children }) => {
  return (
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
        {children && (
          <OnPage letsThrough own={notice.stands}>{children}</OnPage>
        )}
      </Box>
    </Box>
  );
};

const BannerTrailing: React.FC<{
  actions?: BannerProps['actions'];
  variant: BannerVariant;
  notice: Notice;
  dismissible: boolean;
  onDismissClick: () => void;
  dismissLabel: string;
  dataTestId?: string;
}> = ({ actions, variant, notice, dismissible, onDismissClick, dismissLabel, dataTestId }) => (
  <Box className="banner-trailing" display="flex" alignItems="center" gap={1}>
    {actions && actions.length > 0 && (
      <Box className="banner-actions">
        {actions.map((action, index) => (
          <BannerActionButton
            key={index}
            action={action}
            variant={variant}
            notice={notice}
            dataTestId={dataTestId}
          />
        ))}
      </Box>
    )}

    {dismissible && (
      <IconButton
        className="banner-dismiss"
        size="small"
        disableFocusRipple
        onClick={onDismissClick}
        aria-label={dismissLabel}
        data-testid={testIdFor(dataTestId, 'close')}
        sx={(theme) => ({
          ...plainIconPress(theme),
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

/** Its colours; the `banner-glass` class turns it into a pane of the paper. */
const noticeOf = (theme: Theme, variant: BannerVariant, className = ''): Notice =>
  bannerNotice(theme, getVariantColor(theme, variant), className.split(/\s+/).includes('banner-glass'));

export const Banner = React.forwardRef<HTMLDivElement, BannerProps>(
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

    const theme = useTheme();
    const notice = noticeOf(theme, variant, className);
    const displayIcon = icon || getVariantIcon(variant);

    const { role: ariaRole, live: ariaLive } = bannerAnnouncement(variant);

    if (!visible) {
      return null;
    }

    return (
      <StyledBanner
        ref={ref}
        notice={notice}
        sticky={sticky}
        fullWidth={fullWidth}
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
          notice={notice}
        >
          {children}
        </BannerBody>

        <BannerTrailing
          actions={actions}
          variant={variant}
          notice={notice}
          dismissible={dismissible}
          onDismissClick={handleDismiss}
          dismissLabel={dismissLabel}
          dataTestId={dataTestId}
        />
      </StyledBanner>
    );
  },
);

Banner.displayName = 'Banner';