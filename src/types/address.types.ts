/**
 * Saved addresses, in the app's terms (spec: 2026-11-01-addresses-design.md).
 *
 * The backend's snake_case shapes live in api.types.ts and are mapped to these
 * inside src/lib/api/address and src/lib/api/location, so screens never see
 * the wire format.
 */

/** The API's own words. "work" is shown as "Office". */
export type AddressLabel = 'home' | 'work' | 'other';

/** How the pin was placed: device GPS, the map, or a search pick. Analytics only. */
export type LocationSource = 'gps' | 'map' | 'manual';

/** Whether the kitchen delivers to an address, as the server decided it. */
export type DeliveryStatus = 'deliverable' | 'out-of-zone' | 'no-pin';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface Address {
  id: number;
  label: AddressLabel;
  /** The name of an "Other" address — "Mom's Place". Always null for Home and Office. */
  customLabel: string | null;
  /** Who receives the order there. */
  name: string;
  /** Their 10-digit number, as a string whatever the wire sent. */
  contact: string;
  /** Flat or house number — the API's address_line1. */
  flat: string;
  floor: string | null;
  building: string | null;
  /** Area / street — the API's address_line2. */
  area: string | null;
  landmark: string | null;
  city: string;
  state: string;
  /** Six digits, as a string. */
  pinCode: string;
  /** The map pin. Null only on addresses saved before pins were required. */
  coordinates: Coordinates | null;
  formattedAddress: string | null;
  placeId: string | null;
  locationSource: LocationSource;
  isDefault: boolean;
  isServiceable: boolean;
  /** Straight-line distance from the kitchen; null without a pin. */
  distanceKm: number | null;
}

/** What the address form saves, already cleaned. */
export interface AddressFields {
  label: AddressLabel;
  customLabel: string | null;
  name: string;
  contact: string;
  flat: string;
  floor: string | null;
  building: string;
  area: string;
  landmark: string | null;
  city: string;
  state: string;
  pinCode: string;
  coordinates: Coordinates;
  formattedAddress: string | null;
  placeId: string | null;
  locationSource: LocationSource;
}

/** A create, in app terms: an optional field is absent when it is empty. */
export interface NewAddress {
  label: AddressLabel;
  customLabel?: string;
  name: string;
  contact: string;
  flat: string;
  floor?: string;
  building: string;
  area: string;
  landmark?: string;
  city: string;
  state: string;
  pinCode: string;
  coordinates: Coordinates;
  formattedAddress?: string;
  placeId?: string;
  locationSource: LocationSource;
  /** Make it the customer's current address. */
  isDefault: boolean;
}

/** An edit: only what changed, null clears a field, and the pin always travels. */
export interface AddressPatch {
  label?: AddressLabel;
  customLabel?: string | null;
  name?: string;
  contact?: string;
  flat?: string;
  floor?: string | null;
  building?: string | null;
  area?: string | null;
  landmark?: string | null;
  city?: string;
  state?: string;
  pinCode?: string;
  coordinates: Coordinates;
  formattedAddress?: string | null;
  placeId?: string | null;
  locationSource?: LocationSource;
}

/** The address Google found at a pin or a place: what the form and the picker use of it. */
export interface LookedUpPlace {
  formattedAddress: string | null;
  placeId: string | null;
  street: string | null;
  area: string | null;
  city: string | null;
  state: string | null;
  pinCode: string | null;
}

/** A lookup at a point: whether we deliver there, and what is there. */
export interface LocationLookup {
  coordinates: Coordinates;
  isServiceable: boolean;
  distanceKm: number;
  /** Null when Google has no address at that spot. */
  address: LookedUpPlace | null;
}

export interface PlaceSuggestion {
  placeId: string;
  primaryText: string;
  secondaryText: string | null;
  distanceKm: number | null;
}

/** A search result handed to the form: the place's lookup, plus the name the customer tapped. */
export interface PickedPlace {
  lookup: LocationLookup;
  /** The tapped search result's name; empty for a spot chosen on the map. */
  name: string;
  /** How the spot was chosen. A search pick is "manual" (the default). */
  source?: LocationSource;
}

/** The address Home, Menu and the Cart deliver to, with what they need to say about it. */
export type CurrentAddress =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'none' }
  | { kind: 'address'; address: Address; delivery: DeliveryStatus };

/** Every input on the address form. */
export type FormFieldKey =
  | 'flat'
  | 'floor'
  | 'building'
  | 'area'
  | 'landmark'
  | 'city'
  | 'state'
  | 'pinCode'
  | 'customLabel'
  | 'receiverName'
  | 'receiverPhone';

export type FieldErrors = Partial<Record<FormFieldKey, string>>;
