const mockGet = jest.fn();
jest.mock('../src/lib/api/api-client', () => ({
  __esModule: true,
  default: { get: (...args: unknown[]) => mockGet(...args) },
}));

import { menuApi, toCategory, toDish } from '../src/lib/api/menu/menu-api';
import type { CategoryPayload, ProductPayload } from '../src/types/api.types';

const PHOTO =
  'https://res.cloudinary.com/dzhvym55t/image/upload/v1795954950/uploads/x.png';

/** The one dish the live server returned on 2026-11-29, in stock. */
const wire: ProductPayload = {
  id: 6,
  name: 'Afghani Chicken',
  description: 'Chicken with grilled and spices.',
  selling_price: 400,
  mrp: 450,
  is_veg: false,
  min_order_qty: 1,
  max_order_qty: 10,
  image: PHOTO,
  category: { id: 30, name: 'Chicken Tandoor' },
  available_stock: true,
};

const ok = <T>(data: T) => ({ data: { success: true, message: 'ok', data } });

beforeEach(() => mockGet.mockReset());

describe('toDish', () => {
  it('maps the live payload', () => {
    expect(toDish(wire)).toEqual({
      id: '6',
      name: 'Afghani Chicken',
      description: 'Chicken with grilled and spices.',
      price: 400,
      mrp: 450,
      isVeg: false,
      minQty: 1,
      maxQty: 10,
      image: PHOTO,
      categoryId: '30',
      categoryName: 'Chicken Tandoor',
      isAvailable: true,
      isBestseller: false,
      isFavourite: false,
    });
  });

  it('reads DECIMAL strings as numbers', () => {
    const dish = toDish({ ...wire, selling_price: '400.00', mrp: '450.50' });
    expect(dish.price).toBe(400);
    expect(dish.mrp).toBe(450.5);
  });

  it('an MRP below the price is raised to the price', () => {
    expect(toDish({ ...wire, mrp: 300 }).mrp).toBe(400);
  });

  it('drops an image that is not https', () => {
    expect(toDish({ ...wire, image: 'Not here the image' }).image).toBeNull();
    expect(toDish({ ...wire, image: 'http://x/y.png' }).image).toBeNull();
    expect(toDish({ ...wire, image: null }).image).toBeNull();
  });

  it('falls back to 1 and 10 for missing limits, and never lets max fall below min', () => {
    const missing = toDish({
      ...wire,
      min_order_qty: null,
      max_order_qty: null,
    });
    expect([missing.minQty, missing.maxQty]).toEqual([1, 10]);

    const inverted = toDish({ ...wire, min_order_qty: 3, max_order_qty: 2 });
    expect([inverted.minQty, inverted.maxQty]).toEqual([3, 3]);

    expect(toDish({ ...wire, min_order_qty: 0 }).minQty).toBe(1);
  });

  it("trims the description, and null becomes ''", () => {
    expect(toDish({ ...wire, description: '  Smoky.  ' }).description).toBe(
      'Smoky.',
    );
    expect(toDish({ ...wire, description: null }).description).toBe('');
  });

  it('maps the coming flags when present', () => {
    // The backend spells it `is_favorite` (commit 33e5277, 29 Nov 2026).
    const dish = toDish({ ...wire, is_bestseller: true, is_favorite: true });
    expect(dish.isBestseller).toBe(true);
    expect(dish.isFavourite).toBe(true);
  });

  it('available_stock false makes the dish unavailable', () => {
    expect(toDish({ ...wire, available_stock: false }).isAvailable).toBe(false);
  });
});

describe('toCategory', () => {
  it('stringifies the id and drops a non-https image', () => {
    const wireCategory: CategoryPayload = {
      id: 30,
      name: 'Chicken Tandoor',
      image: 'Not here the image',
    };
    expect(toCategory(wireCategory)).toEqual({
      id: '30',
      name: 'Chicken Tandoor',
      image: null,
    });
    expect(toCategory({ ...wireCategory, image: PHOTO }).image).toBe(PHOTO);
  });
});

describe('menuApi', () => {
  it('products() GETs /user/products and maps every row', async () => {
    mockGet.mockResolvedValueOnce(
      ok([wire, { ...wire, id: 7, name: 'Malai Tikka' }]),
    );
    const dishes = await menuApi.products();
    expect(mockGet).toHaveBeenCalledWith('/user/products');
    expect(dishes.map(d => [d.id, d.name])).toEqual([
      ['6', 'Afghani Chicken'],
      ['7', 'Malai Tikka'],
    ]);
  });

  it('categories() GETs /user/category/get-all-categories', async () => {
    mockGet.mockResolvedValueOnce(
      ok([{ id: 30, name: 'Chicken Tandoor', image: null }]),
    );
    expect(await menuApi.categories()).toEqual([
      { id: '30', name: 'Chicken Tandoor', image: null },
    ]);
    expect(mockGet).toHaveBeenCalledWith('/user/category/get-all-categories');
  });
});
