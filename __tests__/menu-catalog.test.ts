import {
  buildSections,
  hasBestsellers,
  searchDishes,
} from '../src/components/pages/menu/hooks/use-menu-catalog';
import { sectionAt } from '../src/components/pages/menu/hooks/use-scroll-spy';
import type { Dish, Menu } from '../src/types/menu.types';

const dish = (over: Partial<Dish> & Pick<Dish, 'id' | 'name'>): Dish => ({
  description: '',
  price: 300,
  mrp: 300,
  isVeg: false,
  minQty: 1,
  maxQty: 10,
  image: null,
  categoryId: '30',
  categoryName: 'Tandoor',
  isAvailable: true,
  isBestseller: false,
  isFavourite: false,
  ...over,
});

const chinese = { categoryId: '31', categoryName: 'Chinese' };
const desserts = { categoryId: '32', categoryName: 'Desserts' };

/**
 * The products call's order on purpose: categories interleave, so grouping
 * has to gather each category's dishes without reordering them.
 */
const menu: Menu = {
  categories: [
    { id: '30', name: 'Tandoor', image: 'https://res.cloudinary.com/x.jpg' },
    { id: '31', name: 'Chinese', image: null },
    { id: '32', name: 'Desserts', image: null },
  ],
  dishes: [
    dish({ id: '1', name: 'Afghani Chicken', price: 400, isBestseller: true }),
    dish({
      id: '2',
      name: 'Hakka Noodles',
      price: 250,
      isVeg: true,
      ...chinese,
    }),
    dish({ id: '3', name: 'Malai Tikka', price: 350, description: 'Creamy' }),
    dish({
      id: '4',
      name: 'Gulab Jamun',
      price: 120,
      isVeg: true,
      ...desserts,
    }),
    dish({ id: '5', name: 'Chilli Chicken', price: 250, ...chinese }),
    dish({ id: '6', name: 'Seekh Kebab', price: 350, isBestseller: true }),
    dish({
      id: '7',
      name: 'Chef Platter',
      price: 900,
      categoryId: '99',
      categoryName: 'Specials',
    }),
  ],
};

const ids = (dishes: Dish[]) => dishes.map(d => d.id);

describe('buildSections', () => {
  it("keeps the categories call's order and each category's dishes in the products call's order", () => {
    const sections = buildSections(menu, false, null);
    expect(sections.map(s => s.id)).toEqual(['30', '31', '32', '99']);
    expect(ids(sections[0].items)).toEqual(['1', '3', '6']);
    expect(ids(sections[1].items)).toEqual(['2', '5']);
  });

  it('appends a section for a dish whose category is missing from the list', () => {
    const last = buildSections(menu, false, null).at(-1);
    expect(last).toMatchObject({ id: '99', name: 'Specials', image: null });
    expect(ids(last?.items ?? [])).toEqual(['7']);
  });

  it('holds every dish exactly once', () => {
    const all = buildSections(menu, false, null).flatMap(s => ids(s.items));
    expect(all.sort()).toEqual(ids(menu.dishes).sort());
  });

  it('a section carries its category image', () => {
    expect(buildSections(menu, false, null)[0].image).toBe(
      'https://res.cloudinary.com/x.jpg',
    );
  });

  it('Pure Veg drops non-veg dishes and the sections they empty', () => {
    const sections = buildSections(menu, true, null);
    expect(sections.map(s => s.id)).toEqual(['31', '32']);
    expect(sections.flatMap(s => s.items).every(d => d.isVeg)).toBe(true);
  });

  it('price sort is low to high and stable for ties', () => {
    const [tandoor, chineseSection] = buildSections(menu, false, 'price');
    expect(ids(tandoor.items)).toEqual(['3', '6', '1']);
    // Hakka and Chilli tie at 250: menu order wins.
    expect(ids(chineseSection.items)).toEqual(['2', '5']);
  });

  it('bestseller sort floats bestsellers first, otherwise keeps order', () => {
    const [tandoor] = buildSections(menu, false, 'bestseller');
    expect(ids(tandoor.items)).toEqual(['1', '6', '3']);
  });

  it('an empty menu has no sections', () => {
    expect(buildSections({ categories: [], dishes: [] }, false, null)).toEqual(
      [],
    );
  });
});

describe('searchDishes', () => {
  it('matches the name or the description, ignoring case and spaces', () => {
    expect(ids(searchDishes(menu.dishes, '  CHICKEN ', false, null))).toEqual([
      '1',
      '5',
    ]);
    expect(ids(searchDishes(menu.dishes, 'creamy', false, null))).toEqual([
      '3',
    ]);
  });

  it('an empty or whitespace query matches nothing', () => {
    expect(searchDishes(menu.dishes, '', false, null)).toEqual([]);
    expect(searchDishes(menu.dishes, '   ', false, null)).toEqual([]);
  });

  it('respects Pure Veg and the sort', () => {
    expect(ids(searchDishes(menu.dishes, 'chicken', true, null))).toEqual([]);
    // "n" matches Afghani, Hakka Noodles, Gulab Jamun and Chilli Chicken;
    // Hakka and Chilli tie at 250, so menu order breaks the tie.
    expect(ids(searchDishes(menu.dishes, 'n', false, 'price'))).toEqual([
      '4',
      '2',
      '5',
      '1',
    ]);
  });
});

describe('hasBestsellers', () => {
  it('is true only when a dish is flagged', () => {
    expect(hasBestsellers(menu.dishes)).toBe(true);
    expect(
      hasBestsellers(menu.dishes.map(d => ({ ...d, isBestseller: false }))),
    ).toBe(false);
  });
});

describe('sectionAt (scroll-spy)', () => {
  const sectionIds = ['a', 'b', 'c'];
  const tops = { a: 0, b: 100, c: 250 };

  it('is null above the first section', () => {
    expect(sectionAt(-1, sectionIds, tops)).toBeNull();
  });

  it('names the last section whose top has passed the line', () => {
    expect(sectionAt(0, sectionIds, tops)).toBe('a');
    expect(sectionAt(99, sectionIds, tops)).toBe('a');
    expect(sectionAt(100, sectionIds, tops)).toBe('b');
    expect(sectionAt(10_000, sectionIds, tops)).toBe('c');
  });

  it('stops at a section that has not been measured yet', () => {
    expect(sectionAt(10_000, sectionIds, { a: 0, c: 250 })).toBe('a');
  });
});
