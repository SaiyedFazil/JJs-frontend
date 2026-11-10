import apiClient from '@/lib/api/api-client';
import { ENDPOINTS } from '@/lib/api/endpoints';
import { validationErrors } from '@/lib/api/api-error';
import type {
  AddressPayload,
  CreateAddressBody,
  ProfileApiResponse,
  UpdateAddressBody,
} from '@/types/api.types';
import type {
  Address,
  AddressPatch,
  FieldErrors,
  FormFieldKey,
  NewAddress,
} from '@/types/address.types';

/**
 * The wire format stops here. Screens read `Address`, so a rename on the
 * server costs one edit in this file rather than one per component.
 */
const fromWire = (payload: AddressPayload): Address => ({
  id: payload.id,
  label: payload.label,
  customLabel: payload.custom_label,
  name: payload.name,
  // A Postgres BIGINT: the server sends it as a string or a number.
  contact: String(payload.contact),
  flat: payload.address_line1,
  floor: payload.floor,
  building: payload.building,
  area: payload.address_line2,
  landmark: payload.landmark,
  city: payload.city,
  state: payload.state,
  pinCode: String(payload.pin_code),
  coordinates:
    payload.latitude === null || payload.longitude === null
      ? null
      : { latitude: payload.latitude, longitude: payload.longitude },
  formattedAddress: payload.formatted_address,
  placeId: payload.place_id,
  locationSource: payload.location_source,
  isDefault: payload.is_default,
  isServiceable: payload.is_serviceable,
  distanceKm: payload.distance_km,
});

/** Drops undefined keys, so an absent field is absent on the wire too. */
const compact = <T extends object>(body: T): T =>
  Object.fromEntries(
    Object.entries(body).filter(([, value]) => value !== undefined),
  ) as T;

const toCreateBody = (address: NewAddress): CreateAddressBody =>
  compact({
    label: address.label,
    custom_label: address.label === 'other' ? address.customLabel : undefined,
    name: address.name,
    contact: Number(address.contact),
    address_line1: address.flat,
    address_line2: address.area,
    floor: address.floor,
    building: address.building,
    landmark: address.landmark,
    city: address.city,
    state: address.state,
    pin_code: Number(address.pinCode),
    latitude: address.coordinates.latitude,
    longitude: address.coordinates.longitude,
    formatted_address: address.formattedAddress,
    place_id: address.placeId,
    location_source: address.locationSource,
    is_default: address.isDefault ? true : undefined,
  });

const toUpdateBody = (patch: AddressPatch): UpdateAddressBody =>
  compact({
    label: patch.label,
    custom_label: patch.customLabel,
    name: patch.name,
    contact: patch.contact === undefined ? undefined : Number(patch.contact),
    address_line1: patch.flat,
    address_line2: patch.area,
    floor: patch.floor,
    building: patch.building,
    landmark: patch.landmark,
    city: patch.city,
    state: patch.state,
    pin_code: patch.pinCode === undefined ? undefined : Number(patch.pinCode),
    latitude: patch.coordinates.latitude,
    longitude: patch.coordinates.longitude,
    formatted_address: patch.formattedAddress,
    place_id: patch.placeId,
    location_source: patch.locationSource,
  });

/**
 * A non-2xx response rejects (404, 422, 400 with errors[]): api-client has
 * already given it the server's message. `success: false` on a 2xx is not in
 * the contract, but it is cheap to refuse rather than return nothing.
 */
const unwrap = <T>(response: ProfileApiResponse<T>): T => {
  if (response.success === false) {
    throw new Error(response.message ?? 'Address request failed');
  }
  return response.data;
};

/** Saved addresses: /user/address. */
export const addressApi = {
  /** Every saved address: the default first, then the most recently updated. */
  list: async (): Promise<Address[]> => {
    const response = await apiClient.get<ProfileApiResponse<AddressPayload[]>>(
      ENDPOINTS.ADDRESS.LIST,
    );
    return unwrap(response.data).map(fromWire);
  },

  /** Saves a new address and returns the server's copy (201). */
  create: async (address: NewAddress): Promise<Address> => {
    const response = await apiClient.post<ProfileApiResponse<AddressPayload>>(
      ENDPOINTS.ADDRESS.CREATE,
      toCreateBody(address),
    );
    return fromWire(unwrap(response.data));
  },

  /** Sends only what changed, plus the pin, and returns the server's copy. */
  update: async (id: number, patch: AddressPatch): Promise<Address> => {
    const response = await apiClient.patch<ProfileApiResponse<AddressPayload>>(
      ENDPOINTS.ADDRESS.BY_ID(id),
      toUpdateBody(patch),
    );
    return fromWire(unwrap(response.data));
  },

  /** Makes this the customer's current address everywhere (owner decision 1). */
  makeDefault: async (id: number): Promise<Address> => {
    const body: UpdateAddressBody = { is_default: true };
    const response = await apiClient.patch<ProfileApiResponse<AddressPayload>>(
      ENDPOINTS.ADDRESS.BY_ID(id),
      body,
    );
    return fromWire(unwrap(response.data));
  },

  /** Deletes it. If it was the default, the server hands that to another address. */
  remove: async (id: number): Promise<void> => {
    const response = await apiClient.delete<ProfileApiResponse<AddressPayload>>(
      ENDPOINTS.ADDRESS.BY_ID(id),
    );
    unwrap(response.data);
  },
};

/** Which form input each wire property belongs to. */
const FIELD_OF_PROPERTY: Record<string, FormFieldKey> = {
  address_line1: 'flat',
  address_line2: 'area',
  floor: 'floor',
  building: 'building',
  landmark: 'landmark',
  city: 'city',
  state: 'state',
  pin_code: 'pinCode',
  custom_label: 'customLabel',
  name: 'receiverName',
  contact: 'receiverPhone',
};

/** A 400's errors[] mapped onto the form's inputs; anything else is dropped. */
export const addressFieldErrors = (error: unknown): FieldErrors => {
  const out: FieldErrors = {};
  for (const [property, message] of Object.entries(validationErrors(error))) {
    const field = FIELD_OF_PROPERTY[property];
    if (field) out[field] = message;
  }
  return out;
};
