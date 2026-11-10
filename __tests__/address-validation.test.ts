import {
  cleanPhone,
  cleanPinCode,
  cleanText,
  inputLimit,
  inputMaxLength,
  validateAddressForm,
  validateField,
  type AddressFormValues,
  type ValidationContext,
} from '../src/lib/address-validation';

/** A complete, valid form: each test breaks one thing. */
const valid: AddressFormValues = {
  flat: '351',
  floor: '',
  building: 'Maison Residency',
  area: 'Navrangpura',
  landmark: '',
  city: 'Ahmedabad',
  state: 'Gujarat',
  pinCode: '380009',
  customLabel: '',
  receiverName: '',
  receiverPhone: '',
  label: 'home',
  contactOn: false,
};

const shown: ValidationContext = {
  show: { city: true, state: true, pinCode: true },
};
const hidden: ValidationContext = {
  show: { city: false, state: false, pinCode: false },
};

const errorFor = (
  field: Parameters<typeof validateField>[0],
  value: string,
  overrides: Partial<AddressFormValues> = {},
  ctx: ValidationContext = shown,
) => validateField(field, { ...valid, ...overrides, [field]: value }, ctx);

describe('required fields', () => {
  it.each([
    ['flat', 'Enter your flat or house number'],
    ['building', 'Enter your building or apartment name'],
    ['area', 'Enter your area or street'],
  ] as const)('%s needs a value', (field, message) => {
    expect(errorFor(field, '')).toBe(message);
    expect(errorFor(field, '   ')).toBe(message);
  });

  it('accepts a valid form', () => {
    expect(validateAddressForm(valid, shown)).toEqual({});
  });
});

describe('letters and digits', () => {
  it('needs a letter or digit in the flat', () => {
    expect(errorFor('flat', '-')).toBe('Enter your flat or house number');
    expect(errorFor('flat', '12B')).toBeNull();
    expect(errorFor('flat', 'ફ્લેટ ૧૨')).toBeNull();
  });

  it('accepts a building in any script, and wants an area of two characters', () => {
    expect(errorFor('building', 'શાંતિ એપાર્ટમેન્ટ')).toBeNull();
    expect(errorFor('area', 'A')).toBe('Enter your area or street');
  });

  it('takes a city in any script, without digits', () => {
    expect(errorFor('city', 'Ahmedabad')).toBeNull();
    expect(errorFor('city', 'અમદાવાદ')).toBeNull();
    expect(errorFor('city', 'Ahmedabad 2')).toBe('Enter your city');
  });

  it('asks for city, state and PIN only when they are shown', () => {
    expect(errorFor('city', '', {}, hidden)).toBeNull();
    expect(errorFor('state', '', {}, hidden)).toBeNull();
    expect(errorFor('pinCode', '', {}, hidden)).toBeNull();
    expect(errorFor('state', '')).toBe('Enter your state');
  });
});

describe('PIN code', () => {
  it('is six digits that do not start with 0', () => {
    expect(errorFor('pinCode', '038000')).toBe(
      'Enter a valid 6-digit PIN code',
    );
    expect(errorFor('pinCode', '38000')).toBe('Enter a valid 6-digit PIN code');
    expect(errorFor('pinCode', '380009')).toBeNull();
  });
});

describe('receiver', () => {
  it('asks nothing while the contact toggle is off', () => {
    expect(validateAddressForm(valid, shown)).toEqual({});
  });

  it('checks the name and phone while the toggle is on', () => {
    const on = { contactOn: true };
    expect(errorFor('receiverName', 'A', on)).toBe("Enter the receiver's name");
    expect(errorFor('receiverName', 'R2D2', on)).toBe(
      "Enter the receiver's name",
    );
    expect(errorFor('receiverName', 'Sunita Shah', on)).toBeNull();
    expect(errorFor('receiverPhone', '5820043310', on)).toBe(
      'Enter a valid 10-digit mobile number',
    );
    expect(errorFor('receiverPhone', '9820043310', on)).toBeNull();
  });
});

describe('length', () => {
  it('names the limit of a field that is too long', () => {
    expect(errorFor('flat', 'x'.repeat(101))).toBe(
      'Keep this under 100 characters',
    );
    expect(errorFor('customLabel', 'x'.repeat(31), { label: 'other' })).toBe(
      'Keep this under 30 characters',
    );
    expect(errorFor('landmark', 'x'.repeat(101))).toBe(
      'Keep this under 100 characters',
    );
  });

  it('accepts optional fields left empty', () => {
    expect(errorFor('floor', '')).toBeNull();
    expect(errorFor('landmark', '')).toBeNull();
    expect(errorFor('customLabel', '', { label: 'other' })).toBeNull();
  });

  it('accepts an old saved value over the limit until it is edited', () => {
    const saved = 'x'.repeat(140);
    const ctx = { ...shown, saved: { flat: saved } };
    expect(errorFor('flat', saved, {}, ctx)).toBeNull();
    expect(errorFor('flat', 'x'.repeat(139), {}, ctx)).toBe(
      'Keep this under 100 characters',
    );
  });
});

describe('clean-up', () => {
  it('trims and collapses spaces', () => {
    expect(cleanText('  Shanti   Apartments ')).toBe('Shanti Apartments');
    expect(cleanText('   ')).toBe('');
  });

  it('keeps a phone number to its ten digits', () => {
    expect(cleanPhone('+91 98200 43310')).toBe('9820043310');
    expect(cleanPhone('098200 43310')).toBe('9820043310');
    expect(cleanPhone('98200-43310')).toBe('9820043310');
    expect(cleanPhone('9820')).toBe('9820');
  });

  it('keeps a PIN code to its six digits', () => {
    expect(cleanPinCode('380 009')).toBe('380009');
  });
});

describe('inputMaxLength', () => {
  it('leaves room to paste a formatted phone number or PIN', () => {
    // The input cuts a paste to maxLength before clean-up ever sees it, so
    // "+91 98200 43310" (15) and "380 009" (7) must fit whole.
    expect(inputMaxLength('receiverPhone')).toBeGreaterThanOrEqual(
      '+91 98200 43310'.length,
    );
    expect(inputMaxLength('pinCode')).toBeGreaterThanOrEqual('380 009'.length);
  });

  it('is the text limit for every other field', () => {
    expect(inputMaxLength('flat')).toBe(100);
    expect(inputMaxLength('flat', 'x'.repeat(140))).toBe(140);
    expect(inputMaxLength('customLabel')).toBe(30);
  });
});

describe('inputLimit', () => {
  it("is the app's limit, grown to fit a longer saved value up to the server's", () => {
    expect(inputLimit('flat')).toBe(100);
    expect(inputLimit('flat', 'x'.repeat(140))).toBe(140);
    expect(inputLimit('floor', 'x'.repeat(80))).toBe(50);
  });
});

describe('validateAddressForm', () => {
  it('returns only the failing fields', () => {
    const values = {
      ...valid,
      flat: '',
      pinCode: '12',
      contactOn: true,
      receiverName: 'Asha',
      receiverPhone: '123',
    };
    expect(validateAddressForm(values, shown)).toEqual({
      flat: 'Enter your flat or house number',
      pinCode: 'Enter a valid 6-digit PIN code',
      receiverPhone: 'Enter a valid 10-digit mobile number',
    });
  });
});
