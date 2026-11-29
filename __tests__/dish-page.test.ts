// The page hook reads the menu query (and so the HTTP client); these tests
// are about the pure mapping.
jest.mock('../src/hooks/use-menu', () => ({
  useMenu: jest.fn(),
  useMenuSnapshot: jest.fn(),
}));
jest.mock('../src/lib/menu-query', () => ({ findDish: jest.fn() }));

import { dishToPage } from '../src/components/pages/product-detail/hooks/use-dish-page';
import { resizedImage } from '../src/lib/cloudinary';
import type { Dish } from '../src/types/menu.types';

const PHOTO =
  'https://res.cloudinary.com/dzhvym55t/image/upload/v1795954950/uploads/x.png';

const afghani: Dish = {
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
};

describe('dishToPage', () => {
  it('builds the MenuItem a sample-dish page already renders', () => {
    const { item } = dishToPage(afghani, 1080, 1200);
    expect(item).toEqual({
      id: '6',
      name: 'Afghani Chicken',
      desc: 'Chicken with grilled and spices.',
      price: 400,
      base: 400,
      veg: false,
      cat: 'chicken-tandoor',
      tags: [],
      soldOut: false,
      image: { uri: resizedImage(PHOTO, 1080, 1200) },
    });
  });

  it('marks a sold-out dish, and a bestseller, the way the page reads them', () => {
    const { item } = dishToPage(
      { ...afghani, isAvailable: false, isBestseller: true },
      1080,
      1200,
    );
    expect(item.soldOut).toBe(true);
    expect(item.tags).toEqual(['bestseller']);
  });

  it('a dish with no photo or description has neither', () => {
    const { item, detail } = dishToPage(
      { ...afghani, image: null, description: '' },
      1080,
      1200,
    );
    expect(item.image).toBeUndefined();
    expect(item.desc).toBeUndefined();
    expect(detail.gallery).toEqual([]);
    expect(detail.description).toBeUndefined();
  });

  it('gives a detail with no extras: no rating, reviews, spice, add-ons, notes or pairings', () => {
    const { detail } = dishToPage(afghani, 1080, 1200);
    expect(detail).toMatchObject({
      description: 'Chicken with grilled and spices.',
      ingredients: [],
      reviews: [],
      hasSpiceLevel: false,
      addOns: [],
      takesNotes: false,
      pairings: [],
      gallery: [{ uri: resizedImage(PHOTO, 1080, 1200) }],
    });
    expect(detail.rating).toBeUndefined();
  });

  it('carries the MRP and the quantity limits', () => {
    expect(
      dishToPage({ ...afghani, minQty: 2, maxQty: 6 }, 1080, 1200).extras,
    ).toEqual({ mrp: 450, limits: { min: 2, max: 6 } });
  });
});
