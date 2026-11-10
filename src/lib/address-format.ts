import type {
  Address,
  AddressFields,
  AddressPatch,
  CurrentAddress,
  DeliveryStatus,
  NewAddress,
} from '@/types/address.types';

/**
 * Pure rules for showing and saving addresses — titles, the one-line address,
 * which address is current, and the bodies the API module sends. Shared by
 * the address screens, Home, Menu and the Cart.
 */

const isBlank = (value: string | null | undefined): boolean =>
  value === null || value === undefined || value.trim() === '';

/** Two values that are both missing (null or '') count as equal. */
const same = (a: string | null | undefined, b: string | null | undefined) =>
  isBlank(a) && isBlank(b) ? true : a === b;

/** "Home", "Office" (the API's `work`), or an Other address's own name. */
export const addressTitle = (
  a: Pick<Address, 'label' | 'customLabel'>,
): string => {
  if (a.label === 'home') return 'Home';
  if (a.label === 'work') return 'Office';
  return isBlank(a.customLabel) ? 'Other' : (a.customLabel as string);
};

const floorPart = (floor: string | null): string | null => {
  if (isBlank(floor)) return null;
  const text = (floor as string).trim();
  return /floor$/i.test(text) ? text : `${text} floor`;
};

/** Flat, floor, building, area, then "City PIN" — skipping what's empty. */
export const addressLine = (a: Address): string =>
  [
    a.flat,
    floorPart(a.floor),
    a.building,
    a.area,
    [a.city, a.pinCode].filter(part => !isBlank(part)).join(' '),
  ]
    .filter((part): part is string => !isBlank(part))
    .map(part => part.trim())
    .join(', ');

/** The server decides; this only names its two fields' three combinations. */
export const deliveryStatusOf = (
  a: Pick<Address, 'isServiceable' | 'distanceKm'>,
): DeliveryStatus => {
  if (a.distanceKm === null) return 'no-pin';
  return a.isServiceable ? 'deliverable' : 'out-of-zone';
};

/** "1.9 km". Straight-line, as the server measures it; never "0.0 km". */
export const formatDistance = (km: number): string =>
  `${Math.max(km, 0.1).toFixed(1)} km`;

/** "+91 98200 43310". */
export const formatPhone = (digits: string): string =>
  `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;

/**
 * Whether the customer's own number can be an address's contact: the server
 * takes only a 10-digit number, and only +91 numbers are delivered to.
 */
export const isUsableOwnPhone = (countryCode: string, phone: string): boolean =>
  countryCode === '+91' && /^[6-9][0-9]{9}$/.test(phone);

/** "Sunita Shah · +91 99250 11882", only when someone else receives the order. */
export const receiverLine = (a: Address, ownPhone: string): string | null =>
  a.contact === ownPhone ? null : `${a.name} · ${formatPhone(a.contact)}`;

/**
 * The address Home, Menu and the Cart deliver to: the server's default, or
 * the first address if none is flagged (only ever briefly, mid-update).
 * A cached list beats an error, so a failed refresh never blanks the header.
 */
export const currentAddressOf = (
  list: Address[] | undefined,
  status: 'pending' | 'error' | 'success',
): CurrentAddress => {
  if (!list) return { kind: status === 'error' ? 'unavailable' : 'loading' };
  if (list.length === 0) return { kind: 'none' };
  const address = list.find(a => a.isDefault) ?? list[0];
  return { kind: 'address', address, delivery: deliveryStatusOf(address) };
};

/**
 * The card the list starts on: the default, when we deliver there. An
 * undeliverable default is never preselected — and never moved by the app.
 */
export const preselectedId = (list: Address[]): number | null => {
  const fallback = list.find(a => a.isDefault);
  return fallback && deliveryStatusOf(fallback) === 'deliverable'
    ? fallback.id
    : null;
};

/** Keeps the customer's tapped card through a refetch, while it is still valid. */
export const reconcileChoice = (
  chosenId: number | null,
  list: Address[],
  /** False while the card is only the preselection: it then follows the default. */
  wasTapped = true,
): number | null => {
  if (!wasTapped) return preselectedId(list);
  const chosen = list.find(a => a.id === chosenId);
  return chosen && deliveryStatusOf(chosen) === 'deliverable'
    ? chosen.id
    : preselectedId(list);
};

/** The Home header's caption over its line. */
export const homeHeaderCopy = (
  c: CurrentAddress,
): { caption: string; line: string; tone: 'normal' | 'alert' | 'quiet' } => {
  switch (c.kind) {
    case 'loading':
      return {
        caption: 'Deliver to',
        line: 'Finding your address…',
        tone: 'quiet',
      };
    case 'unavailable':
      return {
        caption: 'Deliver to',
        line: 'Choose delivery address',
        tone: 'normal',
      };
    case 'none':
      return {
        caption: 'Deliver to',
        line: 'Add delivery address',
        tone: 'normal',
      };
    case 'address':
      return c.delivery === 'deliverable'
        ? {
            caption: `Deliver to · ${addressTitle(c.address)}`,
            line: addressLine(c.address),
            tone: 'normal',
          }
        : {
            caption: 'Not delivering here',
            line: `${addressTitle(c.address)} · ${addressLine(c.address)}`,
            tone: 'alert',
          };
  }
};

/** The Menu top bar's single delivery line. */
export const menuBarCopy = (
  c: CurrentAddress,
  etaMinutes: number,
): { line: string; tone: 'normal' | 'alert' } => {
  switch (c.kind) {
    case 'loading':
      return { line: 'Finding your address…', tone: 'normal' };
    case 'unavailable':
      return { line: 'Choose delivery address', tone: 'normal' };
    case 'none':
      return { line: 'Add delivery address', tone: 'normal' };
    case 'address':
      return c.delivery === 'deliverable'
        ? {
            line: `Delivery to ${addressTitle(c.address)} · ${etaMinutes} min`,
            tone: 'normal',
          }
        : {
            line: `Not delivering to ${addressTitle(c.address)}`,
            tone: 'alert',
          };
  }
};

/** Why Proceed to Pay is off for this address, or null when it can go. */
export const checkoutBlocker = (c: CurrentAddress): string | null => {
  switch (c.kind) {
    case 'loading':
      return 'Finding your address…';
    case 'unavailable':
      return 'Choose an address to continue';
    case 'none':
      return 'Add an address to continue';
    case 'address':
      if (c.delivery === 'deliverable') return null;
      return c.delivery === 'no-pin'
        ? 'Pin your address to continue'
        : 'Choose a deliverable address';
  }
};

const present = (value: string | null): string | undefined =>
  isBlank(value) ? undefined : (value as string);

/** A create body: empty optional fields left out, a custom name only for Other. */
export const toNewAddress = (
  fields: AddressFields,
  isDefault: boolean,
): NewAddress => {
  const address: NewAddress = {
    label: fields.label,
    name: fields.name,
    contact: fields.contact,
    flat: fields.flat,
    building: fields.building,
    area: fields.area,
    city: fields.city,
    state: fields.state,
    pinCode: fields.pinCode,
    coordinates: fields.coordinates,
    locationSource: fields.locationSource,
    isDefault,
  };
  const optional = {
    customLabel:
      fields.label === 'other' ? present(fields.customLabel) : undefined,
    floor: present(fields.floor),
    landmark: present(fields.landmark),
    formattedAddress: present(fields.formattedAddress),
    placeId: present(fields.placeId),
  };
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined) {
      (address as unknown as Record<string, string>)[key] = value;
    }
  }
  return address;
};

/** Editable fields whose emptied value is sent as null (the server clears it). */
const CLEARABLE = [
  'floor',
  'building',
  'area',
  'landmark',
  'formattedAddress',
  'placeId',
] as const;
/** Editable fields that are always filled. */
const REQUIRED = [
  'name',
  'contact',
  'flat',
  'city',
  'state',
  'pinCode',
] as const;

/**
 * An edit body: only the editable fields that changed, null to clear, and the
 * pin every time — which also satisfies the server's rule for addresses
 * saved before pins were required.
 */
export const buildAddressPatch = (
  original: Address,
  fields: AddressFields,
): AddressPatch => {
  const patch: AddressPatch = { coordinates: fields.coordinates };
  const out = patch as unknown as Record<string, string | null>;

  if (fields.label !== original.label) patch.label = fields.label;

  // A custom name goes only with Other; switching to Home or Office clears it
  // on the server, and sending one with them would be refused (422).
  if (
    fields.label === 'other' &&
    !same(fields.customLabel, original.customLabel)
  ) {
    patch.customLabel = present(fields.customLabel) ?? null;
  }

  for (const key of REQUIRED) {
    if (fields[key] !== original[key]) out[key] = fields[key];
  }
  for (const key of CLEARABLE) {
    if (!same(fields[key], original[key]))
      out[key] = present(fields[key]) ?? null;
  }
  if (fields.locationSource !== original.locationSource) {
    patch.locationSource = fields.locationSource;
  }
  return patch;
};
