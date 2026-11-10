const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
const mockDelete = jest.fn();
jest.mock('../src/lib/api/api-client', () => ({
  __esModule: true,
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));

import {
  addressApi,
  addressFieldErrors,
} from '../src/lib/api/address/address-api';
import type { AddressPayload } from '../src/types/api.types';
import type { NewAddress } from '../src/types/address.types';

const wireHome: AddressPayload = {
  id: 1,
  label: 'home',
  custom_label: null,
  name: 'Aarav Shah',
  country_code: '+91',
  contact: 9876543210,
  address_line1: '351',
  address_line2: 'Navrangpura',
  floor: null,
  building: 'Maison Residency',
  landmark: null,
  city: 'Ahmedabad',
  state: 'Gujarat',
  pin_code: 380009,
  latitude: 23.0365,
  longitude: 72.5611,
  formatted_address: 'Maison Residency, Navrangpura, Ahmedabad',
  place_id: 'ChIJhome',
  location_source: 'map',
  is_default: true,
  is_serviceable: true,
  distance_km: 1.89,
};

const wireMoms: AddressPayload = {
  ...wireHome,
  id: 3,
  label: 'other',
  custom_label: "Mom's Place",
  contact: '9925011882',
  latitude: null,
  longitude: null,
  is_default: false,
  is_serviceable: false,
  distance_km: null,
};

const ok = <T>(data: T) => ({ data: { success: true, message: 'ok', data } });

const coordinates = { latitude: 23.0365, longitude: 72.5611 };

const newHome: NewAddress = {
  label: 'home',
  name: 'Aarav Shah',
  contact: '9820043310',
  flat: 'Flat 12',
  building: 'Shanti Apartments',
  area: 'MG Road, Navrangpura',
  city: 'Ahmedabad',
  state: 'Gujarat',
  pinCode: '380009',
  coordinates,
  formattedAddress: 'Shanti Apartments, MG Road, Navrangpura, Ahmedabad',
  placeId: 'ChIJshanti',
  locationSource: 'gps',
  isDefault: true,
};

beforeEach(() => jest.clearAllMocks());

describe('addressApi.list', () => {
  it('maps the list from the wire, contact as a string or a number', async () => {
    mockGet.mockResolvedValue(ok([wireHome, wireMoms]));

    const [home, moms] = await addressApi.list();

    expect(mockGet).toHaveBeenCalledWith('/user/address/all-addresses');
    expect(home).toEqual({
      id: 1,
      label: 'home',
      customLabel: null,
      name: 'Aarav Shah',
      contact: '9876543210',
      flat: '351',
      floor: null,
      building: 'Maison Residency',
      area: 'Navrangpura',
      landmark: null,
      city: 'Ahmedabad',
      state: 'Gujarat',
      pinCode: '380009',
      coordinates: { latitude: 23.0365, longitude: 72.5611 },
      formattedAddress: 'Maison Residency, Navrangpura, Ahmedabad',
      placeId: 'ChIJhome',
      locationSource: 'map',
      isDefault: true,
      isServiceable: true,
      distanceKm: 1.89,
    });
    expect(moms).toMatchObject({
      contact: '9925011882',
      customLabel: "Mom's Place",
      coordinates: null,
      isServiceable: false,
      distanceKm: null,
    });
  });

  it('refuses success: false', async () => {
    mockGet.mockResolvedValue({
      data: { success: false, message: 'Nope', data: [] },
    });

    await expect(addressApi.list()).rejects.toThrow('Nope');
  });
});

describe('addressApi.create', () => {
  it('sends numbers and leaves out what is absent', async () => {
    mockPost.mockResolvedValue(ok(wireHome));

    await addressApi.create(newHome);

    const [path, body] = mockPost.mock.calls[0];
    expect(path).toBe('/user/address');
    expect(body).toEqual({
      label: 'home',
      name: 'Aarav Shah',
      contact: 9820043310,
      address_line1: 'Flat 12',
      address_line2: 'MG Road, Navrangpura',
      building: 'Shanti Apartments',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pin_code: 380009,
      latitude: 23.0365,
      longitude: 72.5611,
      formatted_address: 'Shanti Apartments, MG Road, Navrangpura, Ahmedabad',
      place_id: 'ChIJshanti',
      location_source: 'gps',
      is_default: true,
    });
    expect('floor' in body).toBe(false);
    expect('landmark' in body).toBe(false);
    expect('custom_label' in body).toBe(false);
  });

  it('sends no is_default unless asked to', async () => {
    mockPost.mockResolvedValue(ok(wireHome));

    await addressApi.create({ ...newHome, isDefault: false });

    expect('is_default' in mockPost.mock.calls[0][1]).toBe(false);
  });

  it('sends the custom name for an Other address', async () => {
    mockPost.mockResolvedValue(ok(wireMoms));

    await addressApi.create({
      ...newHome,
      label: 'other',
      customLabel: "Mom's Place",
    });

    expect(mockPost.mock.calls[0][1]).toMatchObject({
      label: 'other',
      custom_label: "Mom's Place",
    });
  });

  it("returns the server's copy", async () => {
    mockPost.mockResolvedValue(ok(wireHome));

    await expect(addressApi.create(newHome)).resolves.toMatchObject({
      id: 1,
      contact: '9876543210',
    });
  });
});

describe('addressApi.update, makeDefault and remove', () => {
  it('sends snake_case, null to clear, and both coordinates', async () => {
    mockPatch.mockResolvedValue(ok(wireHome));

    await addressApi.update(10, {
      floor: null,
      customLabel: null,
      coordinates,
    });

    expect(mockPatch).toHaveBeenCalledWith('/user/address/10', {
      floor: null,
      custom_label: null,
      latitude: 23.0365,
      longitude: 72.5611,
    });
  });

  it('patches only is_default to make an address the default', async () => {
    mockPatch.mockResolvedValue(ok(wireHome));

    await addressApi.makeDefault(10);

    expect(mockPatch).toHaveBeenCalledWith('/user/address/10', {
      is_default: true,
    });
  });

  it('deletes by id', async () => {
    mockDelete.mockResolvedValue(ok(wireHome));

    await addressApi.remove(10);

    expect(mockDelete).toHaveBeenCalledWith('/user/address/10');
  });
});

describe('addressFieldErrors', () => {
  it('maps wire properties to form fields and drops the rest', () => {
    const error = {
      message: 'Validation failed',
      response: {
        status: 400,
        data: {
          errors: [
            {
              property: 'address_line1',
              constraints: { isNotEmpty: 'Address line 1 is required' },
            },
            {
              property: 'contact',
              constraints: { min: 'Contact number must be exactly 10 digits' },
            },
            {
              property: 'latitude',
              constraints: {
                isDefined: 'Latitude is required: pin the address on the map',
              },
            },
          ],
        },
      },
    };

    expect(addressFieldErrors(error)).toEqual({
      flat: 'Address line 1 is required',
      receiverPhone: 'Contact number must be exactly 10 digits',
    });
  });
});
