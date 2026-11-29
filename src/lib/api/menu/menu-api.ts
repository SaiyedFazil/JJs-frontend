import apiClient from '@/lib/api/api-client';
import { ENDPOINTS } from '@/lib/api/endpoints';
import type {
  CategoryPayload,
  ProductPayload,
  ProfileApiResponse,
} from '@/types/api.types';
import type { Dish, DishCategory } from '@/types/menu.types';

/** What the menu falls back to when the server sends no limits. */
const DEFAULT_MIN_QTY = 1;
const DEFAULT_MAX_QTY = 10;

const unwrap = <T>(response: ProfileApiResponse<T>): T => response.data;

/** Only a hosted https photo: anything else would reach the screen as a broken image. */
const httpsOrNull = (url: string | null | undefined): string | null =>
  typeof url === 'string' && /^https:\/\//i.test(url.trim())
    ? url.trim()
    : null;

/** A whole number of 1 or more, or the fallback. */
const positiveInt = (value: number | null | undefined, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 1
    ? Math.floor(value)
    : fallback;

/**
 * The wire format stops here. Screens read `Dish`, so a rename on the server
 * costs one edit in this file rather than one per component.
 */
export const toDish = (p: ProductPayload): Dish => {
  const price = Number(p.selling_price);
  const minQty = positiveInt(p.min_order_qty, DEFAULT_MIN_QTY);
  return {
    id: String(p.id),
    name: p.name,
    description: (p.description ?? '').trim(),
    price,
    // An MRP below the price would read as a negative discount.
    mrp: Math.max(Number(p.mrp), price),
    isVeg: p.is_veg,
    minQty,
    maxQty: Math.max(positiveInt(p.max_order_qty, DEFAULT_MAX_QTY), minQty),
    image: httpsOrNull(p.image),
    categoryId: String(p.category.id),
    categoryName: p.category.name,
    // The one line to change if the backend renames this to `is_available`.
    isAvailable: p.available_stock === true,
    isBestseller: p.is_bestseller === true,
    // Confirm the key's spelling when the backend ships it (its routes say "favorite").
    isFavourite: p.is_favourite === true,
  };
};

export const toCategory = (c: CategoryPayload): DishCategory => ({
  id: String(c.id),
  name: c.name,
  image: httpsOrNull(c.image),
});

export const menuApi = {
  /** Every category with at least one active dish, in the restaurant's order. Public. */
  categories: async (): Promise<DishCategory[]> => {
    const response = await apiClient.get<ProfileApiResponse<CategoryPayload[]>>(
      ENDPOINTS.MENU.CATEGORIES,
    );
    return unwrap(response.data).map(toCategory);
  },

  /** Every active dish, in menu order, in one response. Needs the session. */
  products: async (): Promise<Dish[]> => {
    const response = await apiClient.get<ProfileApiResponse<ProductPayload[]>>(
      ENDPOINTS.MENU.PRODUCTS,
    );
    return unwrap(response.data).map(toDish);
  },
};
