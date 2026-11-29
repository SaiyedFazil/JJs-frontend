import { useMemo } from 'react';
import type { Dish, Menu } from '@/types/menu.types';

/** 'bestseller' is offered only while some dish carries the flag. No rating sort: ratings are admin-only. */
export type MenuSort = 'bestseller' | 'price';

/** One category of the menu, holding only the dishes that survive the filters. */
export interface MenuSection {
  id: string;
  name: string;
  /** The category's photo for the jump sheet, or null. */
  image: string | null;
  items: Dish[];
}

const ORDER: Record<MenuSort, (a: Dish, b: Dish) => number> = {
  bestseller: (a, b) => Number(b.isBestseller) - Number(a.isBestseller),
  price: (a, b) => a.price - b.price,
};

/** Stable, so dishes that tie keep their menu order. */
const sortDishes = (dishes: Dish[], sort: MenuSort | null) =>
  sort ? [...dishes].sort(ORDER[sort]) : dishes;

const passesVeg = (dish: Dish, vegOnly: boolean) => !vegOnly || dish.isVeg;

/**
 * Every category in the categories call's order, each holding its dishes in
 * the products call's order. A dish whose category isn't in the list (one
 * created between the two calls) still appears, in a section of its own at
 * the end. A section the veg filter empties is dropped, so its tab
 * disappears with it rather than jumping nowhere.
 */
export const buildSections = (
  menu: Menu,
  vegOnly: boolean,
  sort: MenuSort | null,
): MenuSection[] => {
  const byCategory = new Map<string, Dish[]>();
  for (const dish of menu.dishes) {
    const list = byCategory.get(dish.categoryId);
    if (list) list.push(dish);
    else byCategory.set(dish.categoryId, [dish]);
  }

  const listed = menu.categories.map(c => ({
    id: c.id,
    name: c.name,
    image: c.image,
  }));
  const listedIds = new Set(listed.map(c => c.id));
  const orphans = [...byCategory.values()]
    .map(dishes => dishes[0])
    .filter(first => !listedIds.has(first.categoryId))
    .map(first => ({
      id: first.categoryId,
      name: first.categoryName,
      image: null,
    }));

  return [...listed, ...orphans]
    .map(c => ({
      ...c,
      items: sortDishes(
        (byCategory.get(c.id) ?? []).filter(d => passesVeg(d, vegOnly)),
        sort,
      ),
    }))
    .filter(s => s.items.length > 0);
};

/** Name or description, case-insensitive. An empty query matches nothing. */
export const searchDishes = (
  dishes: Dish[],
  query: string,
  vegOnly: boolean,
  sort: MenuSort | null,
): Dish[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return sortDishes(
    dishes.filter(
      d =>
        passesVeg(d, vegOnly) &&
        (d.name.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q)),
    ),
    sort,
  );
};

/** Whether the Bestseller sort means anything yet (the backend adds the flag later). */
export const hasBestsellers = (dishes: Dish[]): boolean =>
  dishes.some(d => d.isBestseller);

const NO_DISHES: Dish[] = [];

export const useMenuCatalog = ({
  menu,
  query,
  vegOnly,
  sort,
}: {
  menu: Menu | undefined;
  query: string;
  vegOnly: boolean;
  sort: MenuSort | null;
}) => {
  const dishes = menu?.dishes ?? NO_DISHES;
  const sections = useMemo(
    () => (menu ? buildSections(menu, vegOnly, sort) : []),
    [menu, vegOnly, sort],
  );
  const results = useMemo(
    () => searchDishes(dishes, query, vegOnly, sort),
    [dishes, query, vegOnly, sort],
  );
  const dishCount = useMemo(
    () => sections.reduce((n, s) => n + s.items.length, 0),
    [sections],
  );

  return {
    sections,
    results,
    dishCount,
    isSearching: query.trim().length > 0,
    showBestsellerSort: hasBestsellers(dishes),
  };
};
