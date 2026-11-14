import {
  addressLine,
  addressTitle,
  buildAddressPatch,
  checkoutBlocker,
  currentAddressOf,
  deliveryStatusOf,
  formatDistance,
  formatPhone,
  homeHeaderCopy,
  isUsableOwnPhone,
  menuBarCopy,
  preselectedId,
  receiverLine,
  reconcileChoice,
  toNewAddress,
} from '../src/lib/address-format';
import type {
  Address,
  AddressFields,
  CurrentAddress,
} from '../src/types/address.types';
import { home, moms, office, unpinned } from '../test-utils/address-fixtures';

const current = (address: Address): CurrentAddress => ({
  kind: 'address',
  address,
  delivery: deliveryStatusOf(address),
});

/** An address as the form would save it unchanged. */
const fieldsOf = (a: Address): AddressFields => ({
  label: a.label,
  customLabel: a.customLabel,
  name: a.name,
  contact: a.contact,
  flat: a.flat,
  floor: a.floor,
  building: a.building ?? '',
  area: a.area ?? '',
  landmark: a.landmark,
  city: a.city,
  state: a.state,
  pinCode: a.pinCode,
  coordinates: a.coordinates!,
  formattedAddress: a.formattedAddress,
  placeId: a.placeId,
  locationSource: a.locationSource,
});

describe('addressTitle', () => {
  it('names Home and Office, and Other by its custom name', () => {
    expect(addressTitle(home)).toBe('Home');
    expect(addressTitle(office)).toBe('Office');
    expect(addressTitle(moms)).toBe("Mom's Place");
  });

  it('falls back to "Other" without a custom name', () => {
    expect(addressTitle({ label: 'other', customLabel: null })).toBe('Other');
    expect(addressTitle({ label: 'other', customLabel: '' })).toBe('Other');
  });
});

describe('addressLine', () => {
  it('reads flat, building, area, then city and PIN', () => {
    expect(addressLine(home)).toBe(
      '351, Maison Residency, Navrangpura, Ahmedabad 380009',
    );
  });

  it('puts the floor after the flat', () => {
    expect(addressLine({ ...home, floor: '3rd' })).toBe(
      '351, 3rd floor, Maison Residency, Navrangpura, Ahmedabad 380009',
    );
  });

  it('does not double a floor that already says "floor"', () => {
    expect(addressLine({ ...home, floor: 'Ground floor' })).toBe(
      '351, Ground floor, Maison Residency, Navrangpura, Ahmedabad 380009',
    );
  });

  it('skips the parts that are empty', () => {
    expect(addressLine({ ...home, building: null, area: null })).toBe(
      '351, Ahmedabad 380009',
    );
  });
});

describe('deliveryStatusOf', () => {
  it('reads the three states from the server fields', () => {
    expect(deliveryStatusOf({ isServiceable: true, distanceKm: 1.89 })).toBe(
      'deliverable',
    );
    expect(deliveryStatusOf({ isServiceable: false, distanceKm: 7.2 })).toBe(
      'out-of-zone',
    );
    expect(deliveryStatusOf({ isServiceable: false, distanceKm: null })).toBe(
      'no-pin',
    );
  });
});

describe('formatDistance and formatPhone', () => {
  it('shows one decimal, never less than 0.1 km', () => {
    expect(formatDistance(1.89)).toBe('1.9 km');
    expect(formatDistance(7.2)).toBe('7.2 km');
    expect(formatDistance(0.04)).toBe('0.1 km');
  });

  it('formats an Indian mobile number for display', () => {
    expect(formatPhone('9820043310')).toBe('+91 98200 43310');
  });
});

describe('isUsableOwnPhone', () => {
  it('accepts a +91 number the server takes: 10 digits, no leading 0', () => {
    expect(isUsableOwnPhone('+91', '9820043310')).toBe(true);
    expect(isUsableOwnPhone('+91', '1234567890')).toBe(true);
    expect(isUsableOwnPhone('+91', '0123456789')).toBe(false);
    expect(isUsableOwnPhone('+91', '12345')).toBe(false);
    expect(isUsableOwnPhone('+1', '9820043310')).toBe(false);
  });
});

describe('receiverLine', () => {
  it("shows the receiver only when the number isn't the customer's own", () => {
    expect(receiverLine(moms, '9820043310')).toBe(
      'Sunita Shah · +91 99250 11882',
    );
    expect(receiverLine(home, '9820043310')).toBeNull();
  });
});

describe('currentAddressOf', () => {
  it('waits, or gives up, when there is no list yet', () => {
    expect(currentAddressOf(undefined, 'pending')).toEqual({ kind: 'loading' });
    expect(currentAddressOf(undefined, 'error')).toEqual({
      kind: 'unavailable',
    });
  });

  it('says there is none for an empty list', () => {
    expect(currentAddressOf([], 'success')).toEqual({ kind: 'none' });
  });

  it('is the default, wherever it is in the list', () => {
    const list = [{ ...office, isDefault: false }, home];
    expect(currentAddressOf(list, 'success')).toEqual({
      kind: 'address',
      address: home,
      delivery: 'deliverable',
    });
  });

  it('is the first address when none is flagged', () => {
    const list = [office, { ...home, isDefault: false }];
    expect(currentAddressOf(list, 'success')).toMatchObject({
      kind: 'address',
      address: office,
    });
  });

  it('prefers a stale list over an error', () => {
    const list = [{ ...moms, isDefault: true }];
    expect(currentAddressOf(list, 'error')).toMatchObject({
      kind: 'address',
      delivery: 'out-of-zone',
    });
  });
});

describe('preselectedId', () => {
  it('preselects the default only when we deliver there', () => {
    expect(preselectedId([home, office])).toBe(1);
    expect(preselectedId([{ ...moms, isDefault: true }, office])).toBeNull();
    expect(preselectedId([])).toBeNull();
  });
});

describe('reconcileChoice', () => {
  it('keeps a choice that is still there and deliverable', () => {
    expect(reconcileChoice(2, [home, office])).toBe(2);
  });

  it('falls back when the chosen address is gone', () => {
    expect(reconcileChoice(2, [home])).toBe(1);
  });

  it('falls back when the chosen address stopped being deliverable', () => {
    const list = [home, { ...office, isServiceable: false, distanceKm: 9 }];
    expect(reconcileChoice(2, list)).toBe(1);
  });

  it('starts from the preselection', () => {
    expect(reconcileChoice(null, [home, office])).toBe(1);
  });

  it('follows the default when the customer has not tapped a card', () => {
    // A new Office became the default (for example, just saved on the form).
    const moved = [
      { ...office, isDefault: true },
      { ...home, isDefault: false },
    ];
    expect(reconcileChoice(1, moved, false)).toBe(2);
    expect(reconcileChoice(1, moved, true)).toBe(1);
  });
});

describe('homeHeaderCopy', () => {
  it('names the deliverable address', () => {
    expect(homeHeaderCopy(current(home))).toEqual({
      caption: 'Deliver to · Home',
      line: '351, Maison Residency, Navrangpura, Ahmedabad 380009',
      tone: 'normal',
    });
  });

  it('warns when we do not deliver there', () => {
    expect(homeHeaderCopy(current(moms))).toEqual({
      caption: 'Not delivering here',
      line: "Mom's Place · Flat 12B, Silver Heights, Bopal, Ahmedabad 380058",
      tone: 'alert',
    });
    expect(homeHeaderCopy(current(unpinned))).toMatchObject({
      caption: 'Not delivering here',
      tone: 'alert',
    });
  });

  it('covers no address, loading and an unavailable list', () => {
    expect(homeHeaderCopy({ kind: 'none' })).toEqual({
      caption: 'Deliver to',
      line: 'Add delivery address',
      tone: 'normal',
    });
    expect(homeHeaderCopy({ kind: 'loading' })).toEqual({
      caption: 'Deliver to',
      line: 'Finding your address…',
      tone: 'quiet',
    });
    expect(homeHeaderCopy({ kind: 'unavailable' })).toEqual({
      caption: 'Deliver to',
      line: 'Choose delivery address',
      tone: 'normal',
    });
  });
});

describe('menuBarCopy', () => {
  it('reads the delivery line with the ETA', () => {
    expect(menuBarCopy(current(home), 30)).toEqual({
      line: 'Delivery to Home · 30 min',
      tone: 'normal',
    });
  });

  it('warns when we do not deliver there', () => {
    expect(menuBarCopy(current(moms), 30)).toEqual({
      line: "Not delivering to Mom's Place",
      tone: 'alert',
    });
  });

  it('covers no address, loading and an unavailable list', () => {
    expect(menuBarCopy({ kind: 'none' }, 30)).toEqual({
      line: 'Add delivery address',
      tone: 'normal',
    });
    expect(menuBarCopy({ kind: 'loading' }, 30)).toEqual({
      line: 'Finding your address…',
      tone: 'normal',
    });
    expect(menuBarCopy({ kind: 'unavailable' }, 30)).toEqual({
      line: 'Choose delivery address',
      tone: 'normal',
    });
  });
});

describe('checkoutBlocker', () => {
  it('lets a deliverable address through', () => {
    expect(checkoutBlocker(current(home))).toBeNull();
  });

  it('names what to fix otherwise', () => {
    expect(checkoutBlocker(current(moms))).toBe('Choose a deliverable address');
    expect(checkoutBlocker(current(unpinned))).toBe(
      'Pin your address to continue',
    );
    expect(checkoutBlocker({ kind: 'none' })).toBe(
      'Add an address to continue',
    );
    expect(checkoutBlocker({ kind: 'loading' })).toBe('Finding your address…');
    expect(checkoutBlocker({ kind: 'unavailable' })).toBe(
      'Choose an address to continue',
    );
  });
});

describe('toNewAddress', () => {
  it('leaves out the optional fields that are empty', () => {
    const result = toNewAddress(
      { ...fieldsOf(home), formattedAddress: null, placeId: null },
      true,
    );

    expect('floor' in result).toBe(false);
    expect('landmark' in result).toBe(false);
    expect('customLabel' in result).toBe(false);
    expect('formattedAddress' in result).toBe(false);
    expect('placeId' in result).toBe(false);
    expect(result.isDefault).toBe(true);
  });

  it('keeps the custom name only for an Other address', () => {
    expect(toNewAddress(fieldsOf(moms), false).customLabel).toBe("Mom's Place");
    const homeWithName = { ...fieldsOf(home), customLabel: 'x' };
    expect('customLabel' in toNewAddress(homeWithName, false)).toBe(false);
  });
});

describe('buildAddressPatch', () => {
  it('sends only the pin when nothing changed', () => {
    expect(buildAddressPatch(home, fieldsOf(home))).toEqual({
      coordinates: home.coordinates,
    });
  });

  it('sends null to clear, and the new value for a change', () => {
    const original = { ...home, floor: '3rd' };
    const fields = {
      ...fieldsOf(original),
      floor: null,
      landmark: 'Near the park',
    };

    expect(buildAddressPatch(original, fields)).toEqual({
      floor: null,
      landmark: 'Near the park',
      coordinates: home.coordinates,
    });
  });

  it('lets the server clear the custom name when Other becomes Home', () => {
    const patch = buildAddressPatch(moms, { ...fieldsOf(moms), label: 'home' });
    expect(patch).toEqual({ label: 'home', coordinates: moms.coordinates });
  });

  it('sends a changed or cleared custom name for an Other address', () => {
    expect(
      buildAddressPatch(moms, { ...fieldsOf(moms), customLabel: "Ma's" }),
    ).toEqual({ customLabel: "Ma's", coordinates: moms.coordinates });
    expect(
      buildAddressPatch(moms, { ...fieldsOf(moms), customLabel: null }),
    ).toEqual({ customLabel: null, coordinates: moms.coordinates });
  });

  it('turns Home into Other without inventing a custom name', () => {
    const patch = buildAddressPatch(home, {
      ...fieldsOf(home),
      label: 'other',
    });
    expect(patch).toEqual({ label: 'other', coordinates: home.coordinates });
  });

  it('sends a changed receiver', () => {
    const fields = {
      ...fieldsOf(home),
      name: 'Sunita Shah',
      contact: '9925011882',
    };
    expect(buildAddressPatch(home, fields)).toEqual({
      name: 'Sunita Shah',
      contact: '9925011882',
      coordinates: home.coordinates,
    });
  });

  it('never sends read-only fields', () => {
    const patch = buildAddressPatch(home, {
      ...fieldsOf(home),
      flat: '12',
      locationSource: 'gps',
    });
    for (const key of ['id', 'isDefault', 'isServiceable', 'distanceKm']) {
      expect(key in patch).toBe(false);
    }
  });
});
