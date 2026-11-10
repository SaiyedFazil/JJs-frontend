import apiClient from '@/lib/api/api-client';
import { ENDPOINTS } from '@/lib/api/endpoints';
import type {
  LocationLookupPayload,
  PlaceSuggestionPayload,
  ProfileApiResponse,
} from '@/types/api.types';
import type {
  Coordinates,
  LocationLookup,
  PlaceSuggestion,
} from '@/types/address.types';

/**
 * The backend's Google lookups: what is under a map pin, search-as-you-type,
 * and a picked suggestion's details. The app never calls Google's Geocoding
 * or Places APIs itself — the paid key stays on the server.
 */

const lookupFromWire = (payload: LocationLookupPayload): LocationLookup => ({
  coordinates: { latitude: payload.latitude, longitude: payload.longitude },
  isServiceable: payload.is_serviceable,
  distanceKm: payload.distance_km,
  address: payload.address && {
    formattedAddress: payload.address.formatted_address,
    placeId: payload.address.place_id,
    building: payload.address.building,
    street: payload.address.street,
    area: payload.address.area,
    city: payload.address.city,
    state: payload.address.state,
    pinCode:
      payload.address.pin_code === null
        ? null
        : String(payload.address.pin_code),
  },
});

const suggestionFromWire = (
  payload: PlaceSuggestionPayload,
): PlaceSuggestion => ({
  placeId: payload.place_id,
  primaryText: payload.primary_text,
  secondaryText: payload.secondary_text,
  distanceKm: payload.distance_km,
});

const unwrap = <T>(response: ProfileApiResponse<T>): T => {
  if (response.success === false) {
    throw new Error(response.message ?? 'Address lookup failed');
  }
  return response.data;
};

export const locationApi = {
  /** What is at this pin. Call when the map settles, never on every frame. */
  reverseGeocode: async (
    at: Coordinates,
    signal?: AbortSignal,
  ): Promise<LocationLookup> => {
    const response = await apiClient.get<
      ProfileApiResponse<LocationLookupPayload>
    >(ENDPOINTS.LOCATION.REVERSE_GEOCODE, {
      params: { latitude: at.latitude, longitude: at.longitude },
      signal,
    });
    return lookupFromWire(unwrap(response.data));
  },

  /** Suggestions for 3–200 characters, biased towards the kitchen. */
  autocomplete: async (
    input: string,
    sessionToken: string,
    signal?: AbortSignal,
  ): Promise<PlaceSuggestion[]> => {
    const response = await apiClient.get<
      ProfileApiResponse<PlaceSuggestionPayload[]>
    >(ENDPOINTS.LOCATION.AUTOCOMPLETE, {
      params: { input, session_token: sessionToken },
      signal,
    });
    return unwrap(response.data).map(suggestionFromWire);
  },

  /** A picked suggestion's pin and address; the same token closes the session. */
  place: async (
    placeId: string,
    sessionToken?: string,
  ): Promise<LocationLookup> => {
    const response = await apiClient.get<
      ProfileApiResponse<LocationLookupPayload>
    >(ENDPOINTS.LOCATION.PLACE(placeId), {
      params: { session_token: sessionToken },
    });
    return lookupFromWire(unwrap(response.data));
  },
};
