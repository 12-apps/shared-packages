import AttachFileOutlined from '@mui/icons-material/AttachFileOutlined';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import Box from '@mui/material/Box/index.js';
import LinearProgress from '@mui/material/LinearProgress/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import type React from 'react';

import type { DragHandlers } from './UploadButton.hooks';
import { UPLOAD_BUTTON_VARIANT, UPLOAD_DROPZONE, UPLOAD_FEEDBACK, UPLOAD_TINT } from './UploadButton.metrics';
import type { UploadButtonCopy } from '../../../copy';
import { rem, sxRem } from '../../../tokens/relative';
import { roleMark, roleWash, roleWord } from '../../../tokens/role-paint';
import { heldOnFill } from '../../../tokens/words-on-fill';
import { Button } from '../Button/Button';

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
        border: `${rem(theme, UPLOAD_DROPZONE.borderWidth)} dashed ${isDragOver ? roleMark(theme, theme.palette.primary) : theme.palette.divider}`,
        borderRadius: UPLOAD_DROPZONE.radiusFactor,
        padding: UPLOAD_DROPZONE.paddingUnits,
        textAlign: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        backgroundColor: isDragOver ? roleWash(theme.palette.primary, UPLOAD_TINT.dragOver) : 'transparent',
        transition: 'all 0.2s ease-in-out',
        ...(!disabled && {
          '&:hover': {
            borderColor: roleMark(theme, theme.palette.primary),
            backgroundColor: roleWash(theme.palette.primary, UPLOAD_TINT.hover),
          },
        }),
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
      <Box sx={{ mb: UPLOAD_DROPZONE.iconGapUnits, opacity: disabled ? UPLOAD_DROPZONE.disabledOpacity : 1 }}>
        {icon || <CloudUploadOutlined sx={{ fontSize: sxRem(UPLOAD_DROPZONE.iconSize), color: 'text.secondary' }} />}
      </Box>
      <Typography
        variant="body1"
        color={disabled ? 'text.secondary' : undefined}
        sx={{ mb: UPLOAD_DROPZONE.labelGapUnits }}
      >
        {label}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {copy.dropzoneHint}
      </Typography>
    </Box>
  );
}

/** The plain-button trigger: the library's own Button, so every state and theme follows it. */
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
  variant: keyof typeof UPLOAD_BUTTON_VARIANT;
  isUploading: boolean;
}): React.ReactElement {
  return (
    <Button
      variant={UPLOAD_BUTTON_VARIANT[variant]}
      disabled={disabled || isUploading}
      onClick={onOpen}
      icon={icon || <AttachFileOutlined fontSize="inherit" />}
      className={className}
      data-testid={dataTestId}
      aria-describedby={describedBy}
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
  const theme = useTheme();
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
          sx={{ color: heldOnFill(theme, roleWord(theme.palette.error)), display: 'block', mt: UPLOAD_FEEDBACK.textGapUnits }}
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
