import { queryOptions } from '@tanstack/react-query';
import { menuApi } from '@/lib/api/menu/menu-api';
import { getCachedMenu, sessionEpoch, setCachedMenu } from '@/lib/storage';
import type { Dish, Menu } from '@/types/menu.types';

/**
 * The menu as server state: one query for both calls. Plain functions rather
 * than hooks, so the cache behaviour is testable without rendering;
 * src/hooks/use-menu.ts wraps them.
 */

export const MENU_KEY = ['menu'] as const;

/**
 * Both calls at once, and a copy kept for the next open's first paint —
 * unless the customer signed out while they were on their way (the copy
 * carries their favourites once the backend sends them).
 */
export const fetchMenu = async (): Promise<Menu> => {
  const started = sessionEpoch();
  const [categories, dishes] = await Promise.all([
    menuApi.categories(),
    menuApi.products(),
  ]);
  const menu = { categories, dishes };
  if (sessionEpoch() === started) setCachedMenu(menu);
  return menu;
};

/**
 * Starts from the copy saved last time, marked as already stale, so the Menu
 * paints at once and still refetches immediately.
 */
export const menuQuery = () =>
  queryOptions({
    queryKey: MENU_KEY,
    queryFn: fetchMenu,
    initialData: getCachedMenu,
    initialDataUpdatedAt: 0,
  });

/**
 * The dish page's view of the menu: the same cache and saved copy, but it
 * never fetches. Opening a dish makes no request; the Menu tab owns the
 * refreshing, and the page updates when it does.
 */
export const menuSnapshotQuery = () =>
  queryOptions({ ...menuQuery(), enabled: false });

/** A real dish by its id, or undefined (a sample dish's slug, or no menu yet). */
export const findDish = (
  menu: Menu | undefined,
  id: string,
): Dish | undefined => menu?.dishes.find(dish => dish.id === id);
