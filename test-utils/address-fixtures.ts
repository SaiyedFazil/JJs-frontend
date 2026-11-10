/**
 * Shared address fixtures for the address tests. Not under __tests__/, where
 * Jest would run this file as a suite of its own.
 *
 * Distances follow the live delivery zone: the kitchen delivers within 5 km.
 */
import type {
  Address,
  Coordinates,
  LocationLookup,
  LookedUpPlace,
} from '../src/types/address.types';

export const home: Address = {
  id: 1,
  label: 'home',
  customLabel: null,
  name: 'Aarav Shah',
  contact: '9820043310',
  flat: '351',
  floor: null,
  building: 'Maison Residency',
  area: 'Navrangpura',
  landmark: null,
  city: 'Ahmedabad',
  state: 'Gujarat',
  pinCode: '380009',
  coordinates: { latitude: 23.0365, longitude: 72.5611 },
  formattedAddress:
    'Maison Residency, Navrangpura, Ahmedabad, Gujarat 380009, India',
  placeId: 'ChIJhome',
  locationSource: 'map',
  isDefault: true,
  isServiceable: true,
  distanceKm: 1.89,
};

export const office: Address = {
  ...home,
  id: 2,
  label: 'work',
  flat: '4th Floor',
  building: 'Titanium Square',
  area: 'Thaltej',
  pinCode: '380059',
  coordinates: { latitude: 23.0469, longitude: 72.5089 },
  formattedAddress:
    'Titanium Square, Thaltej, Ahmedabad, Gujarat 380059, India',
  placeId: 'ChIJoffice',
  isDefault: false,
  distanceKm: 3.4,
};

export const moms: Address = {
  ...home,
  id: 3,
  label: 'other',
  customLabel: "Mom's Place",
  name: 'Sunita Shah',
  contact: '9925011882',
  flat: 'Flat 12B',
  building: 'Silver Heights',
  area: 'Bopal',
  pinCode: '380058',
  coordinates: { latitude: 23.0338, longitude: 72.4634 },
  formattedAddress: 'Silver Heights, Bopal, Ahmedabad, Gujarat 380058, India',
  placeId: 'ChIJmoms',
  isDefault: false,
  isServiceable: false,
  distanceKm: 7.2,
};

/** Saved before map pins were required. */
export const unpinned: Address = {
  ...home,
  id: 4,
  coordinates: null,
  formattedAddress: null,
  placeId: null,
  isDefault: false,
  isServiceable: false,
  distanceKm: null,
};

/** The signed-in customer: their own name and phone, which home uses. */
export const owner = {
  name: 'Aarav Shah',
  phone: '9820043310',
  phoneUsable: true,
};

/** A reverse-geocode result at `at`: deliverable, in Navrangpura unless overridden. */
export const lookupAt = (
  at: Coordinates,
  address: Partial<LookedUpPlace> | null = {},
): LocationLookup => ({
  coordinates: at,
  isServiceable: true,
  distanceKm: 1.9,
  address:
    address === null
      ? null
      : {
          formattedAddress:
            'Shanti Apartments, MG Road, Navrangpura, Ahmedabad, Gujarat 380009, India',
          placeId: 'ChIJshanti',
          building: 'Shanti Apartments',
          street: 'MG Road',
          area: 'Navrangpura',
          city: 'Ahmedabad',
          state: 'Gujarat',
          pinCode: '380009',
          ...address,
        },
});
