/**
 * Global API Response Types
 * Standardized structure for backend responses.
 */
import type { AddressLabel, LocationSource } from './address.types';

export interface ApiResponse<T> {
  status: boolean;
  message?: string;
  data: T;
  error?: string;
}

export interface PaginatedResponse<T> {
  status: boolean;
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface User {
  id: number;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  countryCode: string;
  phoneNumber: string;
  isOtpVerified: boolean;
  status: string;
  role: string;
}

/** What POST /user/auth/refresh-token returns in `data`. */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends User {
  accessToken: string;
  refreshToken: string;
  profileCompleted: boolean;
}

/**
 * The envelope /user/profile uses — and /user/address and /user/location too,
 * which send the same `{ success, message, data }`.
 *
 * Deliberately separate from ApiResponse: the two generations of this API
 * disagree on the flag's name — the auth endpoints send `status`, these send
 * `success` — and quietly widening ApiResponse would make `status` optional
 * for the callers that legitimately depend on it.
 */
export interface ProfileApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

/**
 * /user/profile's payload, exactly as it comes off the wire: snake_case, and
 * without the `role`/`status` that the auth response carries. Nothing outside
 * user-api should see this shape — it maps to UserProfile there.
 */
export interface UserProfilePayload {
  id: number;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  country_code: string;
  phone_number: string;
}

/**
 * A saved address exactly as /user/address sends it. `contact` is a Postgres
 * BIGINT, so it can arrive as a string or a number. Nothing outside
 * address-api should see this shape — it maps to Address there.
 */
export interface AddressPayload {
  id: number;
  label: AddressLabel;
  custom_label: string | null;
  name: string;
  country_code: string;
  contact: string | number;
  address_line1: string;
  address_line2: string | null;
  floor: string | null;
  building: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pin_code: number;
  latitude: number | null;
  longitude: number | null;
  formatted_address: string | null;
  place_id: string | null;
  location_source: LocationSource;
  is_default: boolean;
  is_serviceable: boolean;
  distance_km: number | null;
}

/** POST /user/address. Numbers stay numbers; an absent key means "not given". */
export interface CreateAddressBody {
  label?: AddressLabel;
  custom_label?: string;
  name: string;
  contact: number;
  address_line1: string;
  address_line2?: string;
  floor?: string;
  building?: string;
  landmark?: string;
  city: string;
  state: string;
  pin_code: number;
  latitude: number;
  longitude: number;
  formatted_address?: string;
  place_id?: string;
  location_source?: LocationSource;
  is_default?: boolean;
}

/**
 * PATCH /user/address/:id. Only editable fields; null clears one. The pin
 * travels as a pair or not at all — makeDefault sends `is_default` alone.
 */
export interface UpdateAddressBody {
  label?: AddressLabel;
  custom_label?: string | null;
  name?: string;
  contact?: number;
  address_line1?: string;
  address_line2?: string | null;
  floor?: string | null;
  building?: string | null;
  landmark?: string | null;
  city?: string;
  state?: string;
  pin_code?: number;
  latitude?: number;
  longitude?: number;
  formatted_address?: string | null;
  place_id?: string | null;
  location_source?: LocationSource;
  is_default?: boolean;
}

/** The address part of a /user/location lookup. Any part can be null. */
export interface LookedUpAddressPayload {
  formatted_address: string | null;
  place_id: string | null;
  building: string | null;
  street: string | null;
  area: string | null;
  city: string | null;
  state: string | null;
  pin_code: number | null;
}

/** /user/location/reverse-geocode and /user/location/place/:id. */
export interface LocationLookupPayload {
  latitude: number;
  longitude: number;
  is_serviceable: boolean;
  distance_km: number;
  address: LookedUpAddressPayload | null;
}

/** One /user/location/autocomplete suggestion. */
export interface PlaceSuggestionPayload {
  place_id: string;
  primary_text: string;
  secondary_text: string | null;
  distance_km: number | null;
}

/** One GET /user/category/get-all-categories row: a category with at least one active dish. */
export interface CategoryPayload {
  id: number;
  name: string;
  /** An https URL, or null; older rows held placeholder text. */
  image: string | null;
}

/** One GET /user/products row: the whole menu comes in one response, in menu order. */
export interface ProductPayload {
  id: number;
  name: string;
  description: string | null;
  /** Postgres DECIMAL: a number today, but a string is read the same way. */
  selling_price: number | string;
  mrp: number | string;
  is_veg: boolean;
  min_order_qty: number | null;
  max_order_qty: number | null;
  /** The primary photo's https URL, or null. */
  image: string | null;
  category: { id: number; name: string };
  /** In this endpoint a boolean: true while the dish is in stock. */
  available_stock: boolean;
  /** The dish is a bestseller. Optional: older servers don't send it. */
  is_bestseller?: boolean;
  /** The dish is in this customer's favourites (personal: never cache across users). */
  is_favorite?: boolean;
}
