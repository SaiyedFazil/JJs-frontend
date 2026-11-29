import { resizedImage } from '../src/lib/cloudinary';
import { discountPercent, rupees } from '../src/lib/dish-pricing';
import {
  quantityAfterAdd,
  quantityAfterRemove,
} from '../src/lib/order-quantity';
import { tileKeyFor } from '../src/constants/category-tiles';
import { CATEGORY_TINT } from '../src/components/ui/ImageTile';

describe('resizedImage', () => {
  const original =
    'https://res.cloudinary.com/dzhvym55t/image/upload/v1795954950/uploads/x.png';

  it('asks Cloudinary for a copy cropped to the box', () => {
    expect(resizedImage(original, 336, 288)).toBe(
      'https://res.cloudinary.com/dzhvym55t/image/upload/c_fill,g_auto,w_336,h_288,f_auto,q_auto/v1795954950/uploads/x.png',
    );
  });

  it('returns any other URL unchanged', () => {
    expect(resizedImage('https://example.com/a.jpg', 336, 288)).toBe(
      'https://example.com/a.jpg',
    );
  });

  it('rounds fractional sizes', () => {
    expect(resizedImage(original, 336.6, 288.2)).toContain('w_337,h_288');
  });
});

describe('discountPercent', () => {
  it('is the saving on the MRP, rounded down', () => {
    expect(discountPercent(400, 450)).toBe(11);
    expect(discountPercent(99, 100)).toBe(1);
  });

  it('is not knocked down a point by floating-point error', () => {
    // (100 - 71) / 100 * 100 is 28.999999999999996 in floating point.
    expect(discountPercent(71, 100)).toBe(29);
    expect(discountPercent(70, 100)).toBe(30);
  });

  it('is 0 with no discount', () => {
    expect(discountPercent(400, 400)).toBe(0);
    expect(discountPercent(400, 300)).toBe(0);
  });
});

describe('rupees', () => {
  it('shows whole rupees without decimals, grouped the Indian way', () => {
    expect(rupees(400)).toBe('₹400');
    expect(rupees(1299)).toBe('₹1,299');
    expect(rupees(125000)).toBe('₹1,25,000');
  });

  it('shows paise to two places', () => {
    expect(rupees(450.5)).toBe('₹450.50');
    expect(rupees(249.99)).toBe('₹249.99');
  });

  it('never shows floating-point noise from a total', () => {
    // 99.9 × 3 is 299.70000000000005 in floating point.
    expect(rupees(99.9 * 3)).toBe('₹299.70');
    expect(rupees(0.1 + 0.2)).toBe('₹0.30');
  });
});

describe('quantityAfterAdd', () => {
  it('the first add puts in the minimum', () => {
    expect(quantityAfterAdd(0, { min: 1, max: 10 })).toBe(1);
    expect(quantityAfterAdd(0, { min: 3, max: 10 })).toBe(3);
  });

  it('adds one up to the cap, then refuses', () => {
    expect(quantityAfterAdd(9, { min: 1, max: 10 })).toBe(10);
    expect(quantityAfterAdd(10, { min: 1, max: 10 })).toBeNull();
  });
});

describe('quantityAfterRemove', () => {
  it('going below the minimum removes the line', () => {
    expect(quantityAfterRemove(1, { min: 1, max: 10 })).toBe(0);
    expect(quantityAfterRemove(3, { min: 3, max: 10 })).toBe(0);
  });

  it('otherwise removes one', () => {
    expect(quantityAfterRemove(4, { min: 3, max: 10 })).toBe(3);
  });
});

describe('tileKeyFor', () => {
  it('matches a category name to its cuisine tile', () => {
    expect(tileKeyFor('Chicken Tandoor')).toBe('chicken-tandoor');
    expect(tileKeyFor("JJ's Tawa Junction")).toBe('tawa');
    expect(tileKeyFor('Main Course · Mutton')).toBe('mutton-main');
    expect(tileKeyFor('Roti / Bread')).toBe('bread');
  });

  it('ignores case and extra spaces', () => {
    expect(tileKeyFor('  sea   food ')).toBe('seafood');
  });

  it('an unknown name gets the neutral tile', () => {
    expect(tileKeyFor('Unknown Thing')).toBe('');
  });

  it("every name on the restaurant's menu has a tile", () => {
    const names = [
      'Chicken Tandoor',
      'Mutton Tandoor',
      'Sea Food',
      "JJ's Tawa Junction",
      'Main Course · Chicken',
      'Main Course · Mutton',
      'Special Sizzlers',
      'Veg Main Course',
      'Non-Veg Chinese',
      'Veg Chinese',
      'Soups',
      'Salad & Papad',
      'Roti / Bread',
      'Beverages',
      'Desserts',
    ];
    for (const name of names) {
      expect(CATEGORY_TINT[tileKeyFor(name)]).toBeDefined();
    }
  });
});
