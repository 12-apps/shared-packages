import ArrowDropDown from '@mui/icons-material/ArrowDropDown';
import PhoneIcon from '@mui/icons-material/Phone';
import Box from '@mui/material/Box/index.js';
import InputAdornment from '@mui/material/InputAdornment/index.js';
import ListItemIcon from '@mui/material/ListItemIcon/index.js';
import ListItemText from '@mui/material/ListItemText/index.js';
import Menu from '@mui/material/Menu/index.js';
import MenuItem from '@mui/material/MenuItem/index.js';
import TextField from '@mui/material/TextField/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import type { FC} from 'react';
import React, { useMemo } from 'react';

import { countriesByDisplayName, countryDisplayName } from './countries';
import { usePhoneInput } from './PhoneInput.hooks';
import { resolvePhoneInputProps, resolveValidation } from './PhoneInput.logic';
import { countryWash, countryWords, paintedAs, validityInk } from './PhoneInput.look';
import { PHONE_INPUT_MENU, PHONE_INPUT_TEXT } from './PhoneInput.metrics';
import type { CountryData,PhoneInputProps } from './PhoneInput.types';
import type { PhoneInputCopy } from '../../../copy';

import { fieldTextFieldStyles } from '../../../tokens/field-height';
import { rem, sxRem } from '../../../tokens/relative';
import { roleBannerWash, roleGradient } from '../../../tokens/role-paint';
import { FIELD_LABEL_SLOTS, FROSTED_LABEL_SLOTS } from '../FieldLabel';
import { fieldWordStyles, frostedFieldStyles, frostedMenuStyles } from '../frosted-field';

// Country data with expanded support

// Styled components
/** The plain variant: MUI's own field, on the theme's field radius. */
const FieldTextField = styled(TextField)(({ theme, variant }) => [fieldTextFieldStyles(theme), ...fieldWordStyles(theme, variant)]);

const GlassTextField = styled(TextField)(({ theme }) => [frostedFieldStyles(theme), ...fieldWordStyles(theme, 'frosted')]);

const CountrySelector = styled(Box, { shouldForwardProp: (prop) => prop !== 'field' })<{ field: string }>(({ theme, field }) => ({
  display: 'flex',
  alignItems: 'center',
  padding: theme.spacing(0.5, 1),
  borderRadius: theme.shape.borderRadius,
  cursor: 'pointer',
  transition: theme.transitions.create(['background-color']),
  ...countryWords(theme, field),
  '&:hover': {
    backgroundColor: countryWash(theme, field) } }));

const CountryMenu = styled(Menu)(({ theme }) => ({
  '& .MuiPaper-root': {
    ...frostedMenuStyles(theme),
    maxHeight: rem(theme, PHONE_INPUT_MENU.maxHeight) } }));

// Helper functions with enhanced validation
// The text field itself with its two adornments. Split out so PhoneInput is
// prop defaults, the hook call and composition.
const PhoneField: React.FC<{
  TextFieldComponent: React.ElementType;
  variant: PhoneInputProps['variant'];
  label?: React.ReactNode;
  placeholder?: string;
  value: string;
  validation: { hasError: boolean; helperText?: React.ReactNode };
  disabled: boolean;
  required: boolean;
  fullWidth: boolean;
  icon?: React.ReactNode;
  isValid: boolean;
  selectedCountry?: CountryData;
  anchorEl: HTMLElement | null;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onFocus: () => void;
  onBlur: () => void;
  onCountryOpen: (event: React.MouseEvent<HTMLElement>) => void;
  onCountryOpenViaKeyboard: (element: HTMLElement) => void;
  copy: PhoneInputCopy;
}> = ({
  TextFieldComponent,
  copy,
  variant,
  label,
  placeholder,
  value,
  validation,
  disabled,
  required,
  fullWidth,
  icon,
  isValid,
  selectedCountry,
  anchorEl,
  onChange,
  onFocus,
  onBlur,
  onCountryOpen,
  onCountryOpenViaKeyboard }) => (
      <TextFieldComponent
        slots={variant === 'glass' ? FROSTED_LABEL_SLOTS : FIELD_LABEL_SLOTS}
        variant={variant === 'glass' ? 'outlined' : variant}
        label={label}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        error={validation.hasError}
        helperText={validation.helperText}
        disabled={disabled}
        required={required}
        fullWidth={fullWidth}
        type="tel"
        data-testid="phone-input-field"
        InputProps={{
          startAdornment: (
            <CountryAdornment
              selectCountryLabel={copy.selectCountry}
              country={selectedCountry}
              menuOpen={Boolean(anchorEl)}
              field={paintedAs(variant)}
              onOpen={onCountryOpen}
              onOpenViaKeyboard={onCountryOpenViaKeyboard}
            />
          ),
          endAdornment: <ValidityAdornment icon={icon} isValid={isValid} disabled={disabled} field={paintedAs(variant)} /> }}
        sx={{
          '& input': {
            letterSpacing: sxRem(PHONE_INPUT_TEXT.letterSpacing) } }}
      />
);

const CountryAdornment: React.FC<{
  country?: CountryData;
  menuOpen: boolean;
  onOpen: (event: React.MouseEvent<HTMLElement>) => void;
  onOpenViaKeyboard: (element: HTMLElement) => void;
  selectCountryLabel: string;
  field: string;
}> = ({ field, country, menuOpen, onOpen, onOpenViaKeyboard, selectCountryLabel }) => (
  <InputAdornment position="start" data-testid="phone-input-start-adornment">
    <CountrySelector
      field={field}
      onClick={onOpen}
      role="button"
      aria-label={selectCountryLabel}
      aria-expanded={menuOpen}
      tabIndex={0}
      data-testid="country-selector"
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onOpenViaKeyboard(e.currentTarget as HTMLElement);
      }}
    >
      <Typography variant="h6" component="span" sx={{ mr: 0.5 }} data-testid="country-flag">
        {country?.flag}
      </Typography>
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mr: 0.5 }}
        data-testid="country-dial-code"
      >
        {country?.dial}
      </Typography>
      <ArrowDropDown fontSize="small" data-testid="country-dropdown-icon" />
    </CountrySelector>
  </InputAdornment>
);

// The trailing icon turns green once the number validates.
const ValidityAdornment: React.FC<{ icon?: React.ReactNode; isValid: boolean; disabled: boolean; field: string }> = ({
  field,
  icon,
  isValid,
  disabled }) => {
  const theme = useTheme();

  if (!icon) return null;

  return (
    <InputAdornment position="end" data-testid="phone-input-end-adornment">
      <Box
        sx={{
          color: validityInk(theme, field, { isValid, disabled }),
          transition: 'color 0.3s ease' }}
        data-testid="phone-input-icon"
      >
        {icon}
      </Box>
    </InputAdornment>
  );
};

const CountryPicker: React.FC<{
  anchorEl: HTMLElement | null;
  selectedCode?: CountryData['code'];
  onClose: () => void;
  onSelect: (country: CountryData) => void;
  countryName?: PhoneInputCopy['countryName'];
}> = ({ anchorEl, selectedCode, onClose, onSelect, countryName }) => {
  const theme = useTheme();
  const listed = useMemo(() => countriesByDisplayName(countryName), [countryName]);

  return (
        <CountryMenu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={onClose}
          anchorOrigin={{
            vertical: 'bottom',
            horizontal: 'left' }}
          transformOrigin={{
            vertical: 'top',
            horizontal: 'left' }}
          data-testid="country-menu"
        >
          {listed.map((country) => (
            <MenuItem
              key={country.code}
              onClick={() => onSelect(country)}
              selected={country.code === selectedCode}
              data-testid={`country-option-${country.code}`}
              sx={{
                '&:hover': {
                  background: roleGradient(135, roleBannerWash(theme.palette.primary, 0.1), roleBannerWash(theme.palette.primary, 0.05)) } }}
            >
              <ListItemIcon sx={{ minWidth: sxRem(36) }}>
                <Typography variant="h5" component="span">
                  {country.flag}
                </Typography>
              </ListItemIcon>
              <ListItemText
                primary={country.displayName}
                secondary={country.dial}
                primaryTypographyProps={{ fontSize: rem(theme, 14.4) }}
                secondaryTypographyProps={{ fontSize: rem(theme, 12.8) }}
              />
            </MenuItem>
          ))}
        </CountryMenu>
  );
};

export const PhoneInput: FC<PhoneInputProps> = (props) => {
  const { copy } = props;
  const {
    variant,
    label,
    placeholder,
    icon,
    defaultValue,
    countryCode: initialCountryCode,
    floating,
    onChange,
    helper,
    error,
    errorMessage,
    disabled,
    required,
    fullWidth } = {
    icon: <PhoneIcon />,
    ...resolvePhoneInputProps(props) };
  const {
    value,
    selectedCountry,
    anchorEl,
    isValid,
    isFocused,
    setIsFocused,
    setAnchorEl,
    handleCountryClick,
    handleCountryClose,
    handleCountrySelect,
    handleChange,
    handleBlur } = usePhoneInput({ defaultValue, initialCountryCode, onChange, formatAsYouType: props.formatAsYouType });

  const validation = resolveValidation({
    error,
    errorMessage,
    isValid,
    value,
    isFocused,
    helper,
    countryName: selectedCountry && countryDisplayName(selectedCountry, copy.countryName),
    copy });

  const TextFieldComponent = variant === 'glass' ? GlassTextField : FieldTextField;

  return (
    <Box data-testid="phone-input-container">
      <PhoneField
        copy={copy}
        TextFieldComponent={TextFieldComponent}
        variant={variant}
        label={floating ? undefined : label}
        placeholder={placeholder}
        value={value}
        validation={validation}
        disabled={disabled}
        required={required}
        fullWidth={fullWidth}
        icon={icon}
        isValid={isValid}
        selectedCountry={selectedCountry}
        anchorEl={anchorEl}
        onChange={handleChange}
        onFocus={() => setIsFocused(true)}
        onBlur={handleBlur}
        onCountryOpen={handleCountryClick}
        onCountryOpenViaKeyboard={setAnchorEl}
      />

      <CountryPicker
        anchorEl={anchorEl}
        selectedCode={selectedCountry?.code}
        onClose={handleCountryClose}
        onSelect={handleCountrySelect}
        countryName={copy.countryName}
      />
    </Box>
  );
};

// Export default
export default PhoneInput;
