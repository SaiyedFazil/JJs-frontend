/**
 * The real storage module over an in-memory MMKV: the shared jest.setup mock
 * predates createMMKV, and these tests are about what lands in storage.
 */
jest.mock('react-native-mmkv', () => {
  const store = new Map<string, unknown>();
  return {
    createMMKV: () => ({
      set: (key: string, value: unknown) => store.set(key, value),
      getString: (key: string) => store.get(key),
      getNumber: (key: string) => store.get(key),
      remove: (key: string) => store.delete(key),
    }),
  };
});

const mockApi = { categories: jest.fn(), products: jest.fn() };
jest.mock('../src/lib/api/menu/menu-api', () => ({
  get menuApi() {
    return mockApi;
  },
}));

import {
  MENU_KEY,
  fetchMenu,
  findDish,
  menuQuery,
  menuSnapshotQuery,
} from '../src/lib/menu-query';
import {
  StorageKeys,
  clearAuthData,
  getCachedMenu,
  storage,
} from '../src/lib/storage';
import type { Dish, DishCategory, Menu } from '../src/types/menu.types';

const tandoor: DishCategory = {
  id: '30',
  name: 'Chicken Tandoor',
  image: null,
};
const afghani: Dish = {
  id: '6',
  name: 'Afghani Chicken',
  description: 'Chicken with grilled and spices.',
  price: 400,
  mrp: 450,
  isVeg: false,
  minQty: 1,
  maxQty: 10,
  image: null,
  categoryId: '30',
  categoryName: 'Chicken Tandoor',
  isAvailable: true,
  isBestseller: false,
  isFavourite: false,
};
const menu: Menu = { categories: [tandoor], dishes: [afghani] };

/** A call the test resolves when it chooses. */
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
};

beforeEach(() => {
  storage.remove(StorageKeys.MENU);
  mockApi.categories.mockReset().mockResolvedValue([tandoor]);
  mockApi.products.mockReset().mockResolvedValue([afghani]);
});

describe('fetchMenu', () => {
  it('calls both endpoints and returns { categories, dishes }', async () => {
    await expect(fetchMenu()).resolves.toEqual(menu);
    expect(mockApi.categories).toHaveBeenCalledTimes(1);
    expect(mockApi.products).toHaveBeenCalledTimes(1);
  });

  it('saves a copy that getCachedMenu reads back', async () => {
    await fetchMenu();
    expect(getCachedMenu()).toEqual(menu);
  });

  it('does not save when the session ended while it was in flight', async () => {
    const products = deferred<Dish[]>();
    mockApi.products.mockReturnValue(products.promise);
    const fetching = fetchMenu();
    clearAuthData(); // signed out while the request was on its way
    products.resolve([afghani]);
    await fetching;
    expect(getCachedMenu()).toBeUndefined();
  });
});

describe('the saved copy', () => {
  it('getCachedMenu ignores a corrupt or wrongly shaped copy', () => {
    storage.set(StorageKeys.MENU, '{');
    expect(getCachedMenu()).toBeUndefined();
    storage.set(StorageKeys.MENU, '[]');
    expect(getCachedMenu()).toBeUndefined();
    storage.set(StorageKeys.MENU, '{"categories":[]}');
    expect(getCachedMenu()).toBeUndefined();
  });

  it('clearAuthData removes the saved menu', async () => {
    await fetchMenu();
    clearAuthData();
    expect(getCachedMenu()).toBeUndefined();
  });

  it('is versioned, so an older shape is never read', () => {
    expect(StorageKeys.MENU).toBe('menu_v1');
  });
});

describe('menuQuery', () => {
  it('starts from the saved copy, marked stale', async () => {
    await fetchMenu();
    const options = menuQuery();
    expect(options.queryKey).toEqual(MENU_KEY);
    expect(MENU_KEY).toEqual(['menu']);
    const initial =
      typeof options.initialData === 'function'
        ? options.initialData()
        : options.initialData;
    expect(initial).toEqual(menu);
    expect(options.initialDataUpdatedAt).toBe(0);
  });
});

describe('menuSnapshotQuery (the dish page)', () => {
  it('reads the same cached menu but never fetches', () => {
    const options = menuSnapshotQuery();
    expect(options.queryKey).toEqual(MENU_KEY);
    expect(options.enabled).toBe(false);
    expect(options.initialData).toBe(menuQuery().initialData);
  });
});

describe('findDish', () => {
  it('finds by string id', () => {
    expect(findDish(menu, '6')).toBe(afghani);
  });

  it('is undefined for an unknown id or no menu', () => {
    expect(findDish(menu, 'tandoori-chicken')).toBeUndefined();
    expect(findDish(undefined, '6')).toBeUndefined();
  });
});
