const mockGet = jest.fn();
jest.mock('../src/lib/api/api-client', () => ({
  __esModule: true,
  default: { get: (...args: unknown[]) => mockGet(...args) },
}));

import { locationApi } from '../src/lib/api/location/location-api';

const ok = <T>(data: T) => ({ data: { success: true, message: 'ok', data } });

const at = { latitude: 23.0365, longitude: 72.5611 };

const wireLookup = {
  latitude: 23.0365,
  longitude: 72.5611,
  is_serviceable: true,
  distance_km: 1.89,
  address: {
    formatted_address:
      'Shanti Apartments, MG Road, Navrangpura, Ahmedabad, Gujarat 380009, India',
    place_id: 'ChIJwe1EZjDG5zsRaYxkjY_tpF0',
    building: 'Shanti Apartments',
    street: 'MG Road',
    area: 'Navrangpura',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pin_code: 380009,
  },
};

beforeEach(() => jest.clearAllMocks());

describe('locationApi.reverseGeocode', () => {
  it('asks for the pin and maps the address', async () => {
    mockGet.mockResolvedValue(ok(wireLookup));
    const signal = new AbortController().signal;

    const lookup = await locationApi.reverseGeocode(at, signal);

    expect(mockGet).toHaveBeenCalledWith('/user/location/reverse-geocode', {
      params: { latitude: 23.0365, longitude: 72.5611 },
      signal,
    });
    expect(lookup).toEqual({
      coordinates: at,
      isServiceable: true,
      distanceKm: 1.89,
      address: {
        formattedAddress:
          'Shanti Apartments, MG Road, Navrangpura, Ahmedabad, Gujarat 380009, India',
        placeId: 'ChIJwe1EZjDG5zsRaYxkjY_tpF0',
        building: 'Shanti Apartments',
        street: 'MG Road',
        area: 'Navrangpura',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pinCode: '380009',
      },
    });
  });

  it('keeps a missing address as null', async () => {
    mockGet.mockResolvedValue(ok({ ...wireLookup, address: null }));

    await expect(locationApi.reverseGeocode(at)).resolves.toMatchObject({
      address: null,
    });
  });

  it('keeps a missing PIN code as null', async () => {
    mockGet.mockResolvedValue(
      ok({ ...wireLookup, address: { ...wireLookup.address, pin_code: null } }),
    );

    const lookup = await locationApi.reverseGeocode(at);

    expect(lookup.address?.pinCode).toBeNull();
  });
});

describe('locationApi.autocomplete', () => {
  it('sends the input with its session token and maps the suggestions', async () => {
    mockGet.mockResolvedValue(
      ok([
        {
          place_id: 'ChIJwe1E',
          primary_text: 'Shanti Apartments',
          secondary_text: 'MG Road, Navrangpura, Ahmedabad, Gujarat',
          distance_km: 1.89,
        },
        {
          place_id: 'ChIJx',
          primary_text: 'Shanti Nagar',
          secondary_text: null,
          distance_km: null,
        },
      ]),
    );
    const signal = new AbortController().signal;

    const suggestions = await locationApi.autocomplete(
      'shanti apart',
      'tok',
      signal,
    );

    expect(mockGet).toHaveBeenCalledWith('/user/location/autocomplete', {
      params: { input: 'shanti apart', session_token: 'tok' },
      signal,
    });
    expect(suggestions).toEqual([
      {
        placeId: 'ChIJwe1E',
        primaryText: 'Shanti Apartments',
        secondaryText: 'MG Road, Navrangpura, Ahmedabad, Gujarat',
        distanceKm: 1.89,
      },
      {
        placeId: 'ChIJx',
        primaryText: 'Shanti Nagar',
        secondaryText: null,
        distanceKm: null,
      },
    ]);
  });
});

describe('locationApi.place', () => {
  it('puts the encoded place id in the path and closes the session', async () => {
    mockGet.mockResolvedValue(ok(wireLookup));

    await locationApi.place('ChIJ:x', 'tok');

    expect(mockGet).toHaveBeenCalledWith('/user/location/place/ChIJ%3Ax', {
      params: { session_token: 'tok' },
    });
  });
});
