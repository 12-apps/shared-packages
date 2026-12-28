import AttachFileOutlined from '@mui/icons-material/AttachFileOutlined';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import LinearProgress from '@mui/material/LinearProgress/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, useTheme } from '@mui/material/styles/index.js';
import type React from 'react';

import type { DragHandlers } from './UploadButton.hooks';
import { UPLOAD_DROPZONE, UPLOAD_FEEDBACK, UPLOAD_TINT } from './UploadButton.metrics';
import type { UploadButtonProps } from './UploadButton.types';
import type { UploadButtonCopy } from '../../../copy';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { rem, sxRem } from '../../../tokens/relative';
import { buttonEmphasis } from '../Button/Button.styles';

/** Shared shape for the two trigger variants. */
export interface TriggerProps {
  copy: UploadButtonCopy;
  label: string;
  icon?: React.ReactNode;
  disabled: boolean;
  className?: string;
  dataTestId?: string;
  describedBy?: string;
  onOpen: () => void;
}

/** The drag-and-drop surface. */
export function UploadDropzone({
  copy,
  label,
  icon,
  disabled,
  className,
  dataTestId,
  describedBy,
  onOpen,
  isDragOver,
  drag,
}: TriggerProps & { isDragOver: boolean; drag: DragHandlers }): React.ReactElement {
  const theme = useTheme();
  return (
    <Box
      component="div"
      {...drag}
      onClick={onOpen}
      sx={{
        border: `${rem(theme, UPLOAD_DROPZONE.borderWidth)} dashed ${isDragOver ? theme.palette.primary.main : theme.palette.divider}`,
        borderRadius: UPLOAD_DROPZONE.radiusFactor,
        padding: UPLOAD_DROPZONE.paddingUnits,
        textAlign: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        backgroundColor: isDragOver ? alpha(theme.palette.primary.main, UPLOAD_TINT.dragOver) : 'transparent',
        transition: 'all 0.2s ease-in-out',
        ...(!disabled && {
          '&:hover': {
            borderColor: theme.palette.primary.main,
            backgroundColor: alpha(theme.palette.primary.main, UPLOAD_TINT.hover),
          },
        }),
        opacity: disabled ? UPLOAD_DROPZONE.disabledOpacity : 1,
      }}
      className={className}
      data-testid={dataTestId}
      role="button"
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
      }}
      aria-describedby={describedBy}
      aria-label={copy.dropzoneRole(label)}
    >
      <Box sx={{ mb: UPLOAD_DROPZONE.iconGapUnits }}>
        {icon || <CloudUploadOutlined sx={{ fontSize: sxRem(UPLOAD_DROPZONE.iconSize), color: 'text.secondary' }} />}
      </Box>
      <Typography variant="body1" sx={{ mb: UPLOAD_DROPZONE.labelGapUnits }}>
        {label}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {copy.dropzoneHint}
      </Typography>
    </Box>
  );
}

/** MUI variant for each non-dropzone appearance. */
const MUI_VARIANT = { outline: 'outlined', ghost: 'text' } as const;

/** The plain-button trigger. */
export function UploadTrigger({
  copy,
  label,
  icon,
  disabled,
  className,
  dataTestId,
  describedBy,
  onOpen,
  variant,
  isUploading,
}: TriggerProps & {
  variant: NonNullable<UploadButtonProps['variant']>;
  isUploading: boolean;
}): React.ReactElement {
  const theme = useTheme();
  return (
    <Button
      variant={MUI_VARIANT[variant as keyof typeof MUI_VARIANT] ?? 'contained'}
      disabled={disabled || isUploading}
      onClick={onOpen}
      startIcon={icon || <AttachFileOutlined />}
      className={className}
      data-testid={dataTestId}
      aria-describedby={describedBy}
      sx={{
        // MUI's raw button draws 36.5px and capitals; the library's Button does neither (FUT-7781).
        ...buttonEmphasis('md', undefined, TAP_FLOOR_PX)(theme),
        textTransform: 'none',
        ...(variant === 'ghost' && {
          '&:hover': { backgroundColor: alpha(theme.palette.primary.main, UPLOAD_TINT.ghostHover) },
        }),
      }}
    >
      {isUploading ? copy.uploading : label}
    </Button>
  );
}

/** The screen-reader live region — drag, progress and error announcements. */
function UploadAnnouncer({
  copy,
  announceDragOver,
  isUploading,
  progress,
  error,
}: {
  copy: UploadButtonCopy;
  announceDragOver: boolean;
  isUploading: boolean;
  progress: number;
  error: string | null;
}): React.ReactElement {
  const theme = useTheme();
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
      style={{
        position: 'absolute',
        left: rem(theme, -10000),
        width: rem(theme, 1),
        height: rem(theme, 1),
        overflow: 'hidden',
      }}
    >
      {announceDragOver && copy.dropReady}
      {isUploading && copy.uploadInProgress(Math.round(progress))}
      {error && copy.errorAnnouncement(error)}
    </div>
  );
}

/** Progress bar, helper text, error text and the live region. */
export function UploadFeedback({
  copy,
  isUploading,
  progress,
  helperText,
  helperId,
  error,
  errorId,
  announceDragOver,
}: {
  copy: UploadButtonCopy;
  isUploading: boolean;
  progress: number;
  helperText?: string;
  helperId?: string;
  error: string | null;
  errorId?: string;
  announceDragOver: boolean;
}): React.ReactElement {
  return (
    <>
      {isUploading && progress > 0 && (
        <Box sx={{ mt: UPLOAD_FEEDBACK.barGapUnits }}>
          <LinearProgress variant="determinate" value={progress} sx={{ borderRadius: 1 }} />
          <Typography variant="caption" sx={{ mt: UPLOAD_FEEDBACK.textGapUnits, display: 'block' }}>
            {copy.percentUploaded(Math.round(progress))}
          </Typography>
        </Box>
      )}

      {helperText && !error && (
        <Typography
          id={helperId}
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', mt: UPLOAD_FEEDBACK.textGapUnits }}
        >
          {helperText}
        </Typography>
      )}

      {error && (
        <Typography
          id={errorId}
          variant="caption"
          color="error"
          sx={{ display: 'block', mt: UPLOAD_FEEDBACK.textGapUnits }}
          role="alert"
        >
          {error}
        </Typography>
      )}

      <UploadAnnouncer
        copy={copy}
        announceDragOver={announceDragOver}
        isUploading={isUploading}
        progress={progress}
        error={error}
      />
    </>
  );
}
