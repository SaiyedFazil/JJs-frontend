import {
  addressFormReducer,
  areaCard,
  canSave,
  firstErrorField,
  initialFormState,
  isAreaLocked,
  toAddressFields,
  visibleFields,
  type AddressFormAction,
  type AddressFormState,
} from '../src/lib/address-form-state';
import { metersBetween } from '../src/lib/geo';
import {
  home,
  lookupAt,
  moms,
  owner,
  unpinned,
} from '../test-utils/address-fixtures';

const A = { latitude: 23.0365, longitude: 72.5611 };
const B = { latitude: 23.0469, longitude: 72.5089 };

const run = (state: AddressFormState, ...actions: AddressFormAction[]) =>
  actions.reduce(addressFormReducer, state);

const fresh = () => initialFormState({ owner });
/** A fresh add with the pin at A and a lookup running there. */
const lookingUpA = () =>
  run(
    fresh(),
    { type: 'pinPlaced', at: A, source: 'gps' },
    { type: 'lookupStarted', at: A },
  );

describe('initial state', () => {
  it('starts an add empty, as Home, with no pin', () => {
    const state = fresh();
    expect(state.mode).toBe('add');
    expect(state.values.label).toBe('home');
    expect(state.values.contactOn).toBe(false);
    expect(state.pin).toBeNull();
  });

  it("turns the contact toggle on when the customer's own number won't do", () => {
    const state = initialFormState({
      owner: { ...owner, phoneUsable: false },
    });
    expect(state.values.contactOn).toBe(true);
  });

  it('opens an edit on the saved values', () => {
    const state = initialFormState({ address: home, owner });
    expect(state.mode).toBe('edit');
    expect(state.values).toMatchObject({
      flat: '351',
      floor: '',
      building: 'Maison Residency',
      area: 'Navrangpura',
      city: 'Ahmedabad',
      pinCode: '380009',
      contactOn: false,
    });
    expect(state.pin).toEqual(home.coordinates);
    expect(state.saved.flat).toBe('351');
  });

  it("pre-fills the receiver when the address isn't the customer's own", () => {
    const state = initialFormState({ address: moms, owner });
    expect(state.values).toMatchObject({
      contactOn: true,
      receiverName: 'Sunita Shah',
      receiverPhone: '9925011882',
      label: 'other',
      customLabel: "Mom's Place",
    });
  });
});

describe('contact details', () => {
  const setLabel = (label: 'home' | 'work' | 'other'): AddressFormAction => ({
    type: 'setLabel',
    label,
  });

  it('are off for Home and Office, and on for Other', () => {
    expect(fresh().values.contactOn).toBe(false);
    expect(run(fresh(), setLabel('other')).values.contactOn).toBe(true);
    expect(
      run(fresh(), setLabel('other'), setLabel('work')).values.contactOn,
    ).toBe(false);
  });

  it("take each label's default again when the label changes", () => {
    const flipped = run(fresh(), { type: 'toggleContact' });
    expect(flipped.values.contactOn).toBe(true);
    expect(run(flipped, setLabel('work')).values.contactOn).toBe(false);
    const offForOther = run(fresh(), setLabel('other'), {
      type: 'toggleContact',
    });
    expect(offForOther.values.contactOn).toBe(false);
    expect(run(offForOther, setLabel('other')).values.contactOn).toBe(true);
  });

  it("stay on for every label when the customer's own number won't do", () => {
    const state = run(
      initialFormState({ owner: { ...owner, phoneUsable: false } }),
      setLabel('other'),
      setLabel('home'),
    );
    expect(state.values.contactOn).toBe(true);
  });

  it('open an edit on its saved choice, then follow the label', () => {
    const theirs = initialFormState({ address: moms, owner });
    expect(theirs.values.contactOn).toBe(true);
    expect(run(theirs, setLabel('home')).values.contactOn).toBe(false);
    const own = initialFormState({ address: home, owner });
    expect(own.values.contactOn).toBe(false);
    expect(run(own, setLabel('other')).values.contactOn).toBe(true);
  });

  it("drop the receiver's errors when they turn off", () => {
    const state = run(fresh(), setLabel('other'), { type: 'validate' });
    expect(state.errors.receiverName).toBeDefined();
    const home_ = run(state, setLabel('home'));
    expect(home_.errors.receiverName).toBeUndefined();
    expect(home_.errors.receiverPhone).toBeUndefined();
  });
});

describe('typing', () => {
  it('keeps a pasted phone and PIN to their digits', () => {
    const state = run(
      fresh(),
      { type: 'edit', field: 'receiverPhone', value: '+91 98200 43310' },
      { type: 'edit', field: 'pinCode', value: '380 009' },
    );
    expect(state.values.receiverPhone).toBe('9820043310');
    expect(state.values.pinCode).toBe('380009');
  });

  it('clears an error as soon as the field passes', () => {
    const withError = run(fresh(), { type: 'validate' });
    expect(withError.errors.flat).toBe('Enter your flat or house number');

    const fixed = run(withError, { type: 'edit', field: 'flat', value: '12' });
    expect(fixed.errors.flat).toBeUndefined();
  });

  it('checks a field the customer typed in when they leave it', () => {
    const touched = run(
      fresh(),
      { type: 'edit', field: 'flat', value: '' },
      { type: 'blur', field: 'flat' },
    );
    expect(touched.errors.flat).toBe('Enter your flat or house number');

    const untouched = run(fresh(), { type: 'blur', field: 'flat' });
    expect(untouched.errors.flat).toBeUndefined();
  });
});

describe('lookups', () => {
  it('fills the area, city, state and PIN, and leaves the building to the customer', () => {
    const state = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A),
    });
    expect(state.values).toMatchObject({
      building: '',
      area: 'MG Road, Navrangpura',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pinCode: '380009',
    });
    expect(state.placeId).toBe('ChIJshanti');
  });

  it('never touches a building the customer typed in', () => {
    const state = run(
      lookingUpA(),
      { type: 'edit', field: 'building', value: 'Rose Villa' },
      { type: 'lookupSucceeded', lookup: lookupAt(A) },
    );
    expect(state.values.building).toBe('Rose Villa');
  });

  it('empties an untouched area when the spot has no street or area', () => {
    const named = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A),
    });
    const bare = run(
      named,
      { type: 'mapMoved', at: B },
      { type: 'lookupStarted', at: B },
      {
        type: 'lookupSucceeded',
        lookup: lookupAt(B, { street: null, area: null }),
      },
    );
    expect(bare.values.area).toBe('');
  });

  it("cuts a lookup's value to the field's limit", () => {
    const state = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A, { street: null, area: 'x'.repeat(300) }),
    });
    expect(state.values.area).toHaveLength(255);
  });

  it('ignores an answer for a spot the map has already left', () => {
    const movedOn = run(
      lookingUpA(),
      { type: 'mapMoved', at: B },
      { type: 'lookupStarted', at: B },
    );
    const after = run(movedOn, {
      type: 'lookupSucceeded',
      lookup: lookupAt(A),
    });
    expect(after).toEqual(movedOn);
    expect(after.lookup).toEqual({ status: 'loading', at: B });
  });

  it('leaves what was typed alone when a lookup fails', () => {
    const typed = run(
      lookingUpA(),
      { type: 'edit', field: 'flat', value: '12' },
      { type: 'edit', field: 'receiverPhone', value: '98' },
      { type: 'validate' },
    );
    const failed = run(typed, {
      type: 'lookupFailed',
      at: A,
      message: 'Too many address lookups. Please wait a moment and try again.',
    });
    expect(failed.values).toEqual(typed.values);
    expect(failed.errors).toEqual(typed.errors);
    expect(canSave(failed)).toBe(true);
  });
});

describe('where the pin came from', () => {
  it('becomes "map" once the customer moves the map', () => {
    const state = run(
      fresh(),
      { type: 'pinPlaced', at: A, source: 'gps' },
      { type: 'mapMoved', at: B },
    );
    expect(state.locationSource).toBe('map');
  });

  it('stays "gps" for a fix the customer has not moved', () => {
    const state = run(fresh(), { type: 'pinPlaced', at: A, source: 'gps' });
    expect(state.locationSource).toBe('gps');
  });

  it('is "manual" for a search pick, named after the place', () => {
    const state = run(fresh(), {
      type: 'placePicked',
      place: { lookup: lookupAt(B), name: 'Titanium Square' },
    });
    expect(state.locationSource).toBe('manual');
    expect(state.pin).toEqual(B);
    expect(state.values.city).toBe('Ahmedabad');
    expect(areaCard(state)).toEqual({
      kind: 'place',
      title: 'Titanium Square',
      subtitle: 'Gujarat 380009',
    });
  });
});

describe('a spot confirmed on the map picker', () => {
  it('keeps where its pin came from', () => {
    const state = run(fresh(), {
      type: 'placePicked',
      place: { lookup: lookupAt(B), name: '', source: 'map' },
    });
    expect(state.locationSource).toBe('map');
    expect(state.pin).toEqual(B);
    // No place name: the card names the area instead.
    expect(areaCard(state)).toMatchObject({ title: 'Navrangpura, Ahmedabad' });
  });
});

describe('the area from the map', () => {
  const lookedUp = (overrides?: Parameters<typeof lookupAt>[1]) =>
    run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A, overrides),
    });

  it('is locked when the lookup named the street or area', () => {
    const state = lookedUp();
    expect(state.values.area).toBe('MG Road, Navrangpura');
    expect(isAreaLocked(state)).toBe(true);
  });

  it('ignores typing while it is locked', () => {
    const state = run(lookedUp(), {
      type: 'edit',
      field: 'area',
      value: 'Somewhere else',
    });
    expect(state.values.area).toBe('MG Road, Navrangpura');
  });

  it('replaces what was typed when the next spot is named', () => {
    const typed = run(
      lookedUp({ street: null, area: null }),
      { type: 'edit', field: 'area', value: 'Old Lane' },
      { type: 'validate' },
    );
    expect(isAreaLocked(typed)).toBe(false);
    const picked = run(typed, {
      type: 'placePicked',
      place: { lookup: lookupAt(B), name: '' },
    });
    expect(picked.values.area).toBe('MG Road, Navrangpura');
    expect(picked.errors.area).toBeUndefined();
    expect(isAreaLocked(picked)).toBe(true);
  });

  it('can be typed when the spot has no street or area', () => {
    const state = lookedUp({ street: null, area: null });
    expect(isAreaLocked(state)).toBe(false);
    const typed = run(state, { type: 'edit', field: 'area', value: 'Lane 4' });
    expect(typed.values.area).toBe('Lane 4');
  });

  it("stays typeable when the map's value wouldn't pass", () => {
    expect(isAreaLocked(lookedUp({ street: null, area: 'X' }))).toBe(false);
  });

  it("is locked on an edit's saved area until the location changes", () => {
    expect(isAreaLocked(initialFormState({ address: home, owner }))).toBe(true);
    const noArea = initialFormState({
      address: { ...home, area: null },
      owner,
    });
    expect(isAreaLocked(noArea)).toBe(false);
  });
});

describe('visibleFields', () => {
  it('shows the PIN field when the lookup has none', () => {
    const state = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A, { pinCode: null }),
    });
    expect(visibleFields(state)).toEqual({
      city: false,
      state: false,
      pinCode: true,
    });
  });

  it("hides an edit's saved city until a lookup lacks one", () => {
    const state = initialFormState({ address: home, owner });
    expect(visibleFields(state).city).toBe(false);
  });

  it('shows all three when the lookup failed', () => {
    const state = run(lookingUpA(), {
      type: 'lookupFailed',
      at: A,
      message: 'Address lookup failed. Please try again.',
    });
    expect(visibleFields(state)).toEqual({
      city: true,
      state: true,
      pinCode: true,
    });
  });
});

describe('areaCard', () => {
  it('is locating while a fix is coming, or while a lookup runs', () => {
    expect(areaCard(run(fresh(), { type: 'locatingStarted' }))).toEqual({
      kind: 'locating',
    });
    expect(areaCard(lookingUpA())).toEqual({ kind: 'locating' });
  });

  it('asks the customer to place the pin when there is no fix', () => {
    expect(areaCard(fresh())).toEqual({ kind: 'unset' });
    const gaveUp = run(
      fresh(),
      { type: 'locatingStarted' },
      { type: 'locatingEnded' },
    );
    expect(areaCard(gaveUp)).toEqual({ kind: 'unset' });
  });

  it("shows a failed lookup's message", () => {
    const state = run(lookingUpA(), {
      type: 'lookupFailed',
      at: A,
      message: 'Address lookup failed. Please try again.',
    });
    expect(areaCard(state)).toEqual({
      kind: 'failed',
      message: 'Address lookup failed. Please try again.',
    });
  });

  it('says so when the spot has no address', () => {
    const state = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A, null),
    });
    expect(areaCard(state)).toEqual({ kind: 'unnamed' });
  });

  it('names the area and city, then the state and PIN', () => {
    const state = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A),
    });
    expect(areaCard(state)).toEqual({
      kind: 'place',
      title: 'Navrangpura, Ahmedabad',
      subtitle: 'Gujarat 380009',
    });
  });

  it('falls back to the street, then the formatted address', () => {
    const street = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A, { area: null }),
    });
    expect(areaCard(street)).toMatchObject({ title: 'MG Road, Ahmedabad' });

    const formatted = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A, { area: null, street: null }),
    });
    expect(areaCard(formatted)).toMatchObject({
      title: 'Shanti Apartments, Ahmedabad',
    });
  });
});

describe('canSave', () => {
  it('waits for a pin, and for a running lookup', () => {
    expect(canSave(fresh())).toBe(false);
    expect(canSave(lookingUpA())).toBe(false);
  });

  it('is off while the map is being dragged', () => {
    const settled = run(lookingUpA(), {
      type: 'lookupSucceeded',
      lookup: lookupAt(A),
    });
    const dragging = run(settled, { type: 'dragStarted' });
    expect(canSave(dragging)).toBe(false);
    expect(canSave(run(dragging, { type: 'dragEnded' }))).toBe(true);
  });
});

describe('the map settling somewhere new', () => {
  const settledAtA = () =>
    run(lookingUpA(), { type: 'lookupSucceeded', lookup: lookupAt(A) });

  it('puts the lookup on hold at the new spot at once', () => {
    const moved = run(lookingUpA(), { type: 'mapMoved', at: B });
    expect(moved.lookup).toEqual({ status: 'loading', at: B });
    expect(canSave(moved)).toBe(false);

    // The old spot's answer, arriving during the 400 ms wait, is ignored.
    const late = run(moved, { type: 'lookupSucceeded', lookup: lookupAt(A) });
    expect(late).toEqual(moved);
  });

  it('keeps the last answer for a nudge under 10 m', () => {
    const nudged = run(settledAtA(), {
      type: 'mapMoved',
      at: { latitude: A.latitude + 0.00004, longitude: A.longitude },
    });
    expect(nudged.lookup.status).toBe('done');
    expect(canSave(nudged)).toBe(true);
  });

  it("never blanks an edit's saved building and area", () => {
    const edit = initialFormState({ address: home, owner });
    const state = run(
      edit,
      { type: 'mapMoved', at: B },
      {
        type: 'lookupSucceeded',
        lookup: lookupAt(B, { street: null, area: null }),
      },
    );
    expect(state.values.building).toBe('Maison Residency');
    expect(state.values.area).toBe('Navrangpura');
  });
});

describe('an address with no pin yet', () => {
  it('cannot be saved until the customer places the pin', () => {
    const edit = initialFormState({ address: unpinned, owner });
    expect(edit.pin).toBeNull();
    expect(canSave(edit)).toBe(false);
    expect(areaCard(edit)).toEqual({ kind: 'unset' });

    const placed = run(
      edit,
      { type: 'mapMoved', at: A },
      { type: 'lookupSucceeded', lookup: lookupAt(A) },
    );
    expect(canSave(placed)).toBe(true);
  });
});

describe('toAddressFields', () => {
  it("sends the customer's own name and number with the toggle off", () => {
    const state = run(
      lookingUpA(),
      { type: 'lookupSucceeded', lookup: lookupAt(A) },
      { type: 'edit', field: 'flat', value: ' 12 ' },
      { type: 'edit', field: 'building', value: '  Shanti   Apartments ' },
    );
    expect(toAddressFields(state, owner)).toMatchObject({
      name: 'Aarav Shah',
      contact: '9820043310',
      flat: '12',
      floor: null,
      building: 'Shanti Apartments',
      coordinates: A,
      locationSource: 'gps',
    });
  });

  it('sends the cleaned receiver with the toggle on', () => {
    const state = run(
      lookingUpA(),
      { type: 'toggleContact' },
      { type: 'edit', field: 'receiverName', value: ' Sunita  Shah ' },
      { type: 'edit', field: 'receiverPhone', value: '99250 11882' },
    );
    expect(toAddressFields(state, owner)).toMatchObject({
      name: 'Sunita Shah',
      contact: '9925011882',
    });
  });

  it('is null without a pin', () => {
    expect(toAddressFields(fresh(), owner)).toBeNull();
  });
});

describe('validate', () => {
  it('asks nothing of the city, state and PIN the lookup supplied', () => {
    const state = run(
      lookingUpA(),
      { type: 'lookupSucceeded', lookup: lookupAt(A) },
      { type: 'validate' },
    );
    expect(visibleFields(state).city).toBe(false);
    expect(state.errors.city).toBeUndefined();
    expect(state.errors.pinCode).toBeUndefined();
  });

  it('asks for a city the customer emptied, which shows its field', () => {
    const state = run(
      lookingUpA(),
      { type: 'lookupSucceeded', lookup: lookupAt(A) },
      { type: 'edit', field: 'city', value: '' },
      { type: 'validate' },
    );
    expect(visibleFields(state).city).toBe(true);
    expect(state.errors.city).toBe('Enter your city');
  });
});

describe('firstErrorField', () => {
  it('follows the order of the form', () => {
    expect(firstErrorField({ area: 'x', flat: 'y' })).toBe('flat');
    expect(firstErrorField({})).toBeNull();
  });
});

describe('metersBetween', () => {
  it('measures a pin move in metres', () => {
    expect(metersBetween(A, A)).toBe(0);
    expect(
      metersBetween(A, {
        latitude: A.latitude + 0.0001,
        longitude: A.longitude,
      }),
    ).toBeCloseTo(11.1, 0);
  });
});
