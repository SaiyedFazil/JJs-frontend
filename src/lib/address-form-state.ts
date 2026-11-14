import { TEXT_LIMITS, type TextLimitKey } from '@/constants/address-fields';
import { LOOKUP_MIN_MOVE_M } from '@/constants/map';
import {
  cleanPhone,
  cleanPinCode,
  cleanText,
  validateAddressForm,
  validateField,
  type AddressFormValues,
  type ValidationContext,
} from '@/lib/address-validation';
import { metersBetween } from '@/lib/geo';
import type {
  Address,
  AddressFields,
  AddressLabel,
  Coordinates,
  FieldErrors,
  FormFieldKey,
  LocationLookup,
  LocationSource,
  PickedPlace,
} from '@/types/address.types';

/**
 * The address form's state, as a pure reducer (spec section 2). The screen's
 * hook (use-address-form) owns the map and the requests; everything decided
 * about values, lookups and errors is here, where it can be tested.
 */

/** The signed-in customer, for an address sent with their own name and number. */
export interface Owner {
  name: string;
  phone: string;
  /** A 10-digit Indian number the server will accept as a contact. */
  phoneUsable: boolean;
}

export type LookupState =
  | { status: 'idle' }
  | { status: 'loading'; at: Coordinates }
  | { status: 'done'; lookup: LocationLookup }
  | { status: 'failed'; at: Coordinates; message: string };

export interface AddressFormState {
  mode: 'add' | 'edit';
  values: AddressFormValues;
  /** An edit's opening values: an unchanged one is accepted over today's limit. */
  saved: Partial<Record<FormFieldKey, string>>;
  /** Fields the customer typed in: lookups never overwrite these. */
  touched: Partial<Record<FormFieldKey, true>>;
  errors: FieldErrors;
  /**
   * Null until there is a spot the customer can stand behind: a GPS fix, a
   * search pick, or the map moved by hand. The fallback centre is only a view,
   * and an old address without a pin stays unpinned until it is placed.
   */
  pin: Coordinates | null;
  /** The opening GPS fix is still on its way. */
  awaitingFix: boolean;
  /** The map is moving under the customer's finger: Save waits for it to settle. */
  dragging: boolean;
  locationSource: LocationSource;
  /** Android gave only an approximate position. */
  approximate: boolean;
  lookup: LookupState;
  /** A search pick's name, shown until the map moves. */
  placeName: string | null;
  /** The customer's own number can be the contact: without it, contact details stay on. */
  ownerPhoneUsable: boolean;
  formattedAddress: string | null;
  placeId: string | null;
}

export type AddressFormAction =
  | { type: 'edit'; field: FormFieldKey; value: string }
  | { type: 'blur'; field: FormFieldKey }
  | { type: 'setLabel'; label: AddressLabel }
  | { type: 'toggleContact' }
  /** The app placed the pin: the opening fix, "Locate me", the fallback centre. */
  | {
      type: 'pinPlaced';
      at: Coordinates;
      source: LocationSource;
      approximate?: boolean;
    }
  /** The customer moved the map and it settled. */
  | { type: 'mapMoved'; at: Coordinates }
  /** A drag began; its settle ends it ('mapMoved'), or 'dragEnded' if it went nowhere new. */
  | { type: 'dragStarted' }
  | { type: 'dragEnded' }
  /** The silent opening GPS fix began, or gave up without one. */
  | { type: 'locatingStarted' }
  | { type: 'locatingEnded' }
  | { type: 'lookupStarted'; at: Coordinates }
  | { type: 'lookupSucceeded'; lookup: LocationLookup }
  | { type: 'lookupFailed'; at: Coordinates; message: string }
  | { type: 'placePicked'; place: PickedPlace }
  | { type: 'validate' }
  | { type: 'serverErrors'; errors: FieldErrors };

export type AreaCardState =
  | { kind: 'locating' }
  /** No pin yet and no fix coming: the customer places it. */
  | { kind: 'unset' }
  | { kind: 'failed'; message: string }
  | { kind: 'unnamed' }
  | { kind: 'place'; title: string; subtitle: string };

/** The inputs in the order the form shows them: Save focuses the first error. */
export const FIELD_ORDER: FormFieldKey[] = [
  'flat',
  'floor',
  'building',
  'area',
  'landmark',
  'city',
  'state',
  'pinCode',
  'customLabel',
  'receiverName',
  'receiverPhone',
];

/**
 * Contact details a label starts with: Home and Office are usually the
 * customer's own, "Other" usually someone else's. Always on when the
 * customer's own number can't be the contact.
 */
const contactDefault = (label: AddressLabel, ownerPhoneUsable: boolean) =>
  label === 'other' || !ownerPhoneUsable;

/** The receiver's errors go with the receiver's fields. */
const withoutReceiverErrors = (errors: FieldErrors): FieldErrors => {
  const rest = { ...errors };
  delete rest.receiverName;
  delete rest.receiverPhone;
  return rest;
};

const EMPTY_VALUES: AddressFormValues = {
  flat: '',
  floor: '',
  building: '',
  area: '',
  landmark: '',
  city: '',
  state: '',
  pinCode: '',
  customLabel: '',
  receiverName: '',
  receiverPhone: '',
  label: 'home',
  contactOn: false,
};

/** An answer only counts for the spot it was asked about. */
const SAME_SPOT_M = 1;

export const initialFormState = ({
  address,
  owner,
}: {
  address?: Address;
  owner: Owner;
}): AddressFormState => {
  const base: AddressFormState = {
    mode: 'add',
    values: {
      ...EMPTY_VALUES,
      contactOn: contactDefault(EMPTY_VALUES.label, owner.phoneUsable),
    },
    saved: {},
    touched: {},
    errors: {},
    pin: null,
    awaitingFix: false,
    dragging: false,
    locationSource: 'map',
    approximate: false,
    lookup: { status: 'idle' },
    placeName: null,
    formattedAddress: null,
    placeId: null,
    ownerPhoneUsable: owner.phoneUsable,
  };
  if (!address) return base;

  const contactOn = address.contact !== owner.phone || !owner.phoneUsable;
  const values: AddressFormValues = {
    flat: address.flat,
    floor: address.floor ?? '',
    building: address.building ?? '',
    area: address.area ?? '',
    landmark: address.landmark ?? '',
    city: address.city,
    state: address.state,
    pinCode: address.pinCode,
    customLabel: address.customLabel ?? '',
    receiverName: contactOn ? address.name : '',
    receiverPhone: contactOn ? address.contact : '',
    label: address.label,
    contactOn,
  };
  const saved: Partial<Record<FormFieldKey, string>> = {};
  for (const field of FIELD_ORDER) saved[field] = values[field];

  return {
    ...base,
    mode: 'edit',
    values,
    saved,
    pin: address.coordinates,
    locationSource: address.locationSource,
    formattedAddress: address.formattedAddress,
    placeId: address.placeId,
  };
};

const contextOf = (state: AddressFormState): ValidationContext => ({
  show: visibleFields(state),
  saved: state.saved,
});

/** Re-checks one field, setting or clearing its error. */
const recheck = (
  state: AddressFormState,
  field: FormFieldKey,
): AddressFormState => {
  const message = validateField(field, state.values, contextOf(state));
  const errors = { ...state.errors };
  if (message) errors[field] = message;
  else delete errors[field];
  return { ...state, errors };
};

const cut = (field: TextLimitKey, value: string) =>
  value.slice(0, TEXT_LIMITS[field].max);

/**
 * What an untouched area becomes after a lookup that names none: empty —
 * except an edit's saved area, which a lookup with nothing to offer never
 * wipes.
 */
const areaWithoutLookup = (state: AddressFormState): string => {
  const current = state.values.area;
  return current !== '' && current === state.saved.area ? current : '';
};

/** The street and area a lookup found, as the form's area field. */
const mapArea = (found: LocationLookup['address']): string =>
  cut('area', [found?.street, found?.area].filter(Boolean).join(', '));

/**
 * A lookup's answer, applied. The area is the map's whenever the map names
 * one, so it always matches the pin; only a spot with no street or area
 * leaves it to the customer. Flat, building and the rest are theirs to type:
 * the map never pre-fills them. City, state and PIN come from the map and
 * stay hidden unless it lacks one.
 */
const applyLookup = (
  state: AddressFormState,
  lookup: LocationLookup,
): AddressFormState => {
  const found = lookup.address;
  const values = { ...state.values };

  if (found?.city) values.city = cut('city', found.city);
  if (found?.state) values.state = cut('state', found.state);
  if (found?.pinCode) values.pinCode = found.pinCode;
  const area = mapArea(found);
  const touched = { ...state.touched };
  const errors = { ...state.errors };
  if (area) {
    values.area = area;
    delete touched.area;
    delete errors.area;
  } else if (!state.touched.area) {
    values.area = areaWithoutLookup(state);
  }

  return {
    ...state,
    values,
    touched,
    errors,
    lookup: { status: 'done', lookup },
    formattedAddress: found?.formattedAddress ?? null,
    placeId: found?.placeId ?? null,
  };
};

const isLoadingAt = (state: AddressFormState, at: Coordinates) =>
  state.lookup.status === 'loading' &&
  metersBetween(state.lookup.at, at) < SAME_SPOT_M;

/** The spot the current lookup is about (asked, answered or failed), if any. */
const lookupSpot = (state: AddressFormState): Coordinates | null => {
  switch (state.lookup.status) {
    case 'loading':
    case 'failed':
      return state.lookup.at;
    case 'done':
      return state.lookup.lookup.coordinates;
    default:
      return null;
  }
};

/**
 * Whether the map has settled far enough from the current lookup's spot to
 * need a new one. The hook asks the same question before it sends a request,
 * so the two never disagree.
 */
export const needsLookupAt = (
  state: AddressFormState,
  at: Coordinates,
): boolean => {
  const spot = lookupSpot(state);
  return !spot || metersBetween(spot, at) >= LOOKUP_MIN_MOVE_M;
};

export const addressFormReducer = (
  state: AddressFormState,
  action: AddressFormAction,
): AddressFormState => {
  switch (action.type) {
    case 'edit': {
      if (action.field === 'area' && isAreaLocked(state)) return state;
      const value =
        action.field === 'receiverPhone'
          ? cleanPhone(action.value)
          : action.field === 'pinCode'
            ? cleanPinCode(action.value)
            : action.value;
      const next: AddressFormState = {
        ...state,
        values: { ...state.values, [action.field]: value },
        touched: { ...state.touched, [action.field]: true },
      };
      return state.errors[action.field] ? recheck(next, action.field) : next;
    }
    case 'blur':
      return state.touched[action.field] ? recheck(state, action.field) : state;
    case 'setLabel': {
      // Each label brings its own default; the switch overrides it until the
      // label changes again.
      const contactOn = contactDefault(action.label, state.ownerPhoneUsable);
      const next = {
        ...state,
        values: { ...state.values, label: action.label, contactOn },
        errors: contactOn ? state.errors : withoutReceiverErrors(state.errors),
      };
      return state.errors.customLabel ? recheck(next, 'customLabel') : next;
    }
    case 'toggleContact': {
      const contactOn = !state.values.contactOn;
      return {
        ...state,
        values: { ...state.values, contactOn },
        errors: contactOn ? state.errors : withoutReceiverErrors(state.errors),
      };
    }
    case 'pinPlaced':
      return {
        ...state,
        pin: action.at,
        awaitingFix: false,
        dragging: false,
        locationSource: action.source,
        approximate: action.approximate ?? false,
        placeName: null,
      };
    case 'mapMoved':
      // A settle far from the current lookup puts it on hold here at once:
      // the old spot's late answer is then ignored, and Save waits for the
      // new one, through the 400 ms before its request is sent.
      return {
        ...state,
        pin: action.at,
        awaitingFix: false,
        dragging: false,
        locationSource: 'map',
        approximate: false,
        placeName: null,
        lookup: needsLookupAt(state, action.at)
          ? { status: 'loading', at: action.at }
          : state.lookup,
      };
    case 'dragStarted':
      return { ...state, dragging: true };
    case 'dragEnded':
      return { ...state, dragging: false };
    case 'locatingStarted':
      return { ...state, awaitingFix: true };
    case 'locatingEnded':
      return { ...state, awaitingFix: false };
    case 'lookupStarted':
      return { ...state, lookup: { status: 'loading', at: action.at } };
    case 'lookupSucceeded':
      return isLoadingAt(state, action.lookup.coordinates)
        ? applyLookup(state, action.lookup)
        : state;
    case 'lookupFailed':
      return isLoadingAt(state, action.at)
        ? {
            ...state,
            lookup: {
              status: 'failed',
              at: action.at,
              message: action.message,
            },
          }
        : state;
    case 'placePicked':
      return applyLookup(
        {
          ...state,
          pin: action.place.lookup.coordinates,
          awaitingFix: false,
          dragging: false,
          locationSource: action.place.source ?? 'manual',
          approximate: false,
          placeName: action.place.name || null,
        },
        action.place.lookup,
      );
    case 'validate':
      return {
        ...state,
        errors: validateAddressForm(state.values, contextOf(state)),
      };
    case 'serverErrors':
      return { ...state, errors: { ...state.errors, ...action.errors } };
  }
};

/**
 * The area can't be typed over while it is the map's: the value the last
 * lookup gave, or an edit's saved one before its location changes. Only a
 * value that passes validation is locked, so the customer can always fix
 * one that doesn't.
 */
export const isAreaLocked = (state: AddressFormState): boolean => {
  const { lookup, values } = state;
  const fromMap =
    lookup.status === 'done'
      ? mapArea(lookup.lookup.address)
      : state.mode === 'edit' && lookup.status === 'idle'
        ? (state.saved.area ?? '')
        : '';
  return (
    fromMap !== '' &&
    values.area === fromMap &&
    validateField('area', values, contextOf(state)) === null
  );
};

/**
 * City, state and PIN are fields only when the lookup didn't supply them:
 * when the value is empty, the lookup failed, or it had no such part.
 */
export const visibleFields = (
  state: AddressFormState,
): { city: boolean; state: boolean; pinCode: boolean } => {
  const { lookup, values } = state;
  const shown = (key: 'city' | 'state' | 'pinCode') =>
    values[key] === '' ||
    lookup.status === 'failed' ||
    (lookup.status === 'done' && lookup.lookup.address?.[key] == null);
  return {
    city: shown('city'),
    state: shown('state'),
    pinCode: shown('pinCode'),
  };
};

const firstPart = (formatted: string | null | undefined) =>
  formatted?.split(',')[0]?.trim() || null;

/** What the card under the map says about the pinned spot. */
export const areaCard = (state: AddressFormState): AreaCardState => {
  const { lookup, values } = state;
  if (state.awaitingFix || lookup.status === 'loading') {
    return { kind: 'locating' };
  }
  if (!state.pin) return { kind: 'unset' };
  if (lookup.status === 'failed')
    return { kind: 'failed', message: lookup.message };
  if (lookup.status === 'done' && !lookup.lookup.address)
    return { kind: 'unnamed' };

  const subtitle = `${values.state} ${values.pinCode}`.trim();
  if (state.placeName)
    return { kind: 'place', title: state.placeName, subtitle };

  const found = lookup.status === 'done' ? lookup.lookup.address : null;
  const place = [
    found?.area,
    found?.street,
    firstPart(found?.formattedAddress),
    values.area,
    firstPart(state.formattedAddress),
  ].find((part): part is string => Boolean(part && part.trim()));
  const city = values.city.trim();
  const title =
    place && city && place !== city
      ? `${place}, ${city}`
      : place || city || 'Pinned location';
  return { kind: 'place', title, subtitle };
};

/**
 * A pin the customer stands behind, the map at rest, and no lookup pending.
 * The lookup itself is optional: a failed one still lets them save.
 */
export const canSave = (state: AddressFormState): boolean =>
  state.pin !== null && !state.dragging && state.lookup.status !== 'loading';

export const firstErrorField = (errors: FieldErrors): FormFieldKey | null =>
  FIELD_ORDER.find(field => errors[field]) ?? null;

const orNull = (value: string) => {
  const text = cleanText(value);
  return text === '' ? null : text;
};

/** The cleaned fields to save, or null while there is no pin. */
export const toAddressFields = (
  state: AddressFormState,
  owner: Owner,
): AddressFields | null => {
  if (!state.pin) return null;
  const { values } = state;
  return {
    label: values.label,
    customLabel: orNull(values.customLabel),
    name: values.contactOn ? cleanText(values.receiverName) : owner.name,
    contact: values.contactOn ? values.receiverPhone : owner.phone,
    flat: cleanText(values.flat),
    floor: orNull(values.floor),
    building: cleanText(values.building),
    area: cleanText(values.area),
    landmark: orNull(values.landmark),
    city: cleanText(values.city),
    state: cleanText(values.state),
    pinCode: values.pinCode,
    coordinates: state.pin,
    formattedAddress: state.formattedAddress,
    placeId: state.placeId,
    locationSource: state.locationSource,
  };
};
