import {
  PHONE_DIGITS,
  PHONE_INPUT_MAX,
  PIN_CODE_DIGITS,
  PIN_CODE_INPUT_MAX,
  TEXT_LIMITS,
  type TextLimitKey,
} from '@/constants/address-fields';
import type {
  AddressLabel,
  FieldErrors,
  FormFieldKey,
} from '@/types/address.types';

/**
 * The address form's checks. Names and places may be written in any script
 * (Gujarati, Hindi, English), so the only character rules are "no digits" and
 * "must contain a letter or digit" — nothing checks for A–Z.
 */

/** The form's raw inputs, exactly as typed. */
export interface AddressFormValues {
  flat: string;
  floor: string;
  building: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  pinCode: string;
  customLabel: string;
  receiverName: string;
  receiverPhone: string;
  label: AddressLabel;
  contactOn: boolean;
}

export interface ValidationContext {
  /** City, state and PIN are asked for only when the lookup didn't supply them. */
  show: { city: boolean; state: boolean; pinCode: boolean };
  /** An edit's saved values: an unchanged saved value is accepted even if it is over today's limit. */
  saved?: Partial<Record<FormFieldKey, string>>;
}

export const FIELD_MESSAGES = {
  flat: 'Enter your flat or house number',
  building: 'Enter your building or apartment name',
  area: 'Enter your area or street',
  city: 'Enter your city',
  state: 'Enter your state',
  pinCode: 'Enter a valid 6-digit PIN code',
  receiverName: "Enter the receiver's name",
  receiverPhone: 'Enter a valid 10-digit mobile number',
} as const;

/** At least one character that isn't whitespace or ASCII punctuation. */
const HAS_LETTER_OR_DIGIT = /[^\s!-/:-@[-`{-~]/;
/** ASCII, Devanagari or Gujarati digits. */
const HAS_DIGIT = /[0-9०-९૦-૯]/;
const PIN_CODE = /^[1-9][0-9]{5}$/;
const MOBILE = /^[6-9][0-9]{9}$/;

/** Trims, and collapses runs of whitespace to one space: "   " is empty. */
export const cleanText = (value: string): string =>
  value.replace(/\s+/g, ' ').trim();

/** Digits only, so a pasted "+91 98200 43310" or "098200 43310" becomes ten. */
export const cleanPhone = (value: string): string => {
  let digits = value.replace(/\D/g, '');
  if (digits.length === PHONE_DIGITS + 2 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === PHONE_DIGITS + 1 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, PHONE_DIGITS);
};

/** Digits only, at most six: a pasted "380 009" becomes "380009". */
export const cleanPinCode = (value: string): string =>
  value.replace(/\D/g, '').slice(0, PIN_CODE_DIGITS);

/**
 * An input's maxLength: the app's limit, grown to fit a longer saved value
 * (otherwise Android would cut it on screen), never past the server's limit.
 */
export const inputLimit = (
  field: TextLimitKey,
  saved?: string | null,
): number =>
  Math.min(
    Math.max(TEXT_LIMITS[field].max, saved?.length ?? 0),
    TEXT_LIMITS[field].server,
  );

/**
 * Any input's maxLength. Phone and PIN take a formatted paste whole — an
 * input cuts a paste to maxLength before onChangeText — and clean-up keeps
 * their digits; every other field is its text limit.
 */
export const inputMaxLength = (
  field: FormFieldKey,
  saved?: string | null,
): number => {
  if (field === 'receiverPhone') return PHONE_INPUT_MAX;
  if (field === 'pinCode') return PIN_CODE_INPUT_MAX;
  return inputLimit(field, saved);
};

const isRequired = (
  field: FormFieldKey,
  values: AddressFormValues,
  ctx: ValidationContext,
): boolean => {
  switch (field) {
    case 'flat':
    case 'building':
    case 'area':
      return true;
    case 'city':
    case 'state':
    case 'pinCode':
      return ctx.show[field];
    case 'receiverName':
    case 'receiverPhone':
      return values.contactOn;
    default:
      return false;
  }
};

/** The message for one field, or null when it passes. */
export const validateField = (
  field: FormFieldKey,
  values: AddressFormValues,
  ctx: ValidationContext,
): string | null => {
  const required = isRequired(field, values, ctx);
  const raw = values[field];

  if (field === 'pinCode') {
    if (!required) return null;
    return PIN_CODE.test(raw) ? null : FIELD_MESSAGES.pinCode;
  }
  if (field === 'receiverPhone') {
    if (!required) return null;
    return MOBILE.test(raw) ? null : FIELD_MESSAGES.receiverPhone;
  }
  // The receiver's name and the custom name only matter when they're in use.
  if (field === 'receiverName' && !values.contactOn) return null;
  if (field === 'customLabel' && values.label !== 'other') return null;

  const value = cleanText(raw);
  const limits = TEXT_LIMITS[field];
  const message = (FIELD_MESSAGES as Record<string, string>)[field];

  if (value === '') return required ? message : null;
  if (value.length < limits.min) return message;
  if (value.length > limits.max && ctx.saved?.[field] !== raw) {
    return `Keep this under ${limits.max} characters`;
  }
  if (
    (field === 'flat' || field === 'building' || field === 'area') &&
    !HAS_LETTER_OR_DIGIT.test(value)
  ) {
    return message;
  }
  if (
    (field === 'city' || field === 'state' || field === 'receiverName') &&
    HAS_DIGIT.test(value)
  ) {
    return message;
  }
  return null;
};

const ALL_FIELDS: FormFieldKey[] = [
  'flat',
  'floor',
  'building',
  'area',
  'landmark',
  'city',
  'state',
  'pinCode',
  'customLabel',
  'receiverName',
  'receiverPhone',
];

/** Every failing field's message; an empty object when the form can be saved. */
export const validateAddressForm = (
  values: AddressFormValues,
  ctx: ValidationContext,
): FieldErrors => {
  const errors: FieldErrors = {};
  for (const field of ALL_FIELDS) {
    const message = validateField(field, values, ctx);
    if (message) errors[field] = message;
  }
  return errors;
};
