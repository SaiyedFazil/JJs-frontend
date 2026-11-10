/**
 * The address form's length limits (spec: "Validation" under the address form).
 *
 * `max` is the app's limit; `server` is what the backend's columns hold. The
 * app's limit is never above the server's: longer text would fail as a
 * database error rather than a clear message. Two are tighter for display —
 * the custom name becomes the address title in "Deliver to …", the Home
 * header, the Menu bar and the Cart, and a real floor fits in 20.
 */
export const TEXT_LIMITS = {
  flat: { min: 1, max: 100, server: 255 },
  floor: { min: 0, max: 20, server: 50 },
  building: { min: 1, max: 150, server: 255 },
  area: { min: 2, max: 255, server: 255 },
  landmark: { min: 0, max: 100, server: 255 },
  city: { min: 2, max: 60, server: 255 },
  state: { min: 2, max: 60, server: 255 },
  customLabel: { min: 0, max: 30, server: 50 },
  receiverName: { min: 2, max: 50, server: 255 },
} as const;

export type TextLimitKey = keyof typeof TEXT_LIMITS;

/** An Indian mobile number. */
export const PHONE_DIGITS = 10;

export const PIN_CODE_DIGITS = 6;

/**
 * What the phone and PIN inputs accept before clean-up: an input cuts a paste
 * to its maxLength first, so these leave room for "+91 98200 43310" and
 * "380 009". Clean-up then keeps 10 and 6 digits.
 */
export const PHONE_INPUT_MAX = 16;
export const PIN_CODE_INPUT_MAX = 10;

/** The backend's autocomplete takes 3–200 characters. */
export const SEARCH_MIN_CHARS = 3;
export const SEARCH_MAX_CHARS = 200;
