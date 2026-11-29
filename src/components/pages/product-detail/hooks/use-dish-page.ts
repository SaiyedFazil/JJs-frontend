import { useMemo } from 'react';
import { PixelRatio } from 'react-native';
import type { Dish, DishDetail, MenuItem } from '@/types/menu.types';
import type { QtyLimits } from '@/lib/order-quantity';
import { resizedImage } from '@/lib/cloudinary';
import { findDish } from '@/lib/menu-query';
import { tileKeyFor } from '@/constants/category-tiles';
import { useMenuSnapshot } from '@/hooks/use-menu';
import { byId } from '@/data/menu';

/** What a real dish brings to the page beyond the sample shape. */
export interface RealDishExtras {
  /** Shown struck through, with "% OFF", when above the price. */
  mrp: number;
  limits: QtyLimits;
}

/**
 * A real dish in the shape the dish page already renders for a sample one:
 * a `MenuItem`, and a `DishDetail` with nothing the API doesn't carry — no
 * rating or reviews, no spice level, add-ons, cooking notes, ingredients or
 * pairings (the order API has nowhere to send them either). The photo,
 * resized to the gallery, is the one gallery frame.
 */
export const dishToPage = (
  dish: Dish,
  photoWidthPx: number,
  photoHeightPx: number,
): { item: MenuItem; detail: DishDetail; extras: RealDishExtras } => {
  const photo = dish.image
    ? { uri: resizedImage(dish.image, photoWidthPx, photoHeightPx) }
    : undefined;
  const description = dish.description || undefined;

  return {
    item: {
      id: dish.id,
      name: dish.name,
      desc: description,
      price: dish.price,
      base: dish.price,
      veg: dish.isVeg,
      cat: tileKeyFor(dish.categoryName),
      tags: dish.isBestseller ? ['bestseller'] : [],
      soldOut: !dish.isAvailable,
      image: photo,
    },
    detail: {
      description,
      ingredients: [],
      prepMinutes: 0,
      serves: '',
      gallery: photo ? [photo] : [],
      rating: undefined,
      reviews: [],
      hasSpiceLevel: false,
      addOns: [],
      takesNotes: false,
      pairings: [],
    },
    extras: {
      mrp: dish.mrp,
      limits: { min: dish.minQty, max: dish.maxQty },
    },
  };
};

/**
 * What the dish page shows for `dishId`: a real dish from the loaded menu
 * (no extra request — the menu query is shared with the Menu tab), else a
 * sample dish (Home still opens those), else nothing.
 */
export const useDishPage = (
  dishId: string,
  photoWidthDp: number,
  photoHeightDp: number,
):
  | { item: MenuItem; detail?: DishDetail; extras?: RealDishExtras }
  | undefined => {
  const { data: menu } = useMenuSnapshot();
  const dish = findDish(menu, dishId);

  return useMemo(() => {
    if (dish) {
      return dishToPage(
        dish,
        PixelRatio.getPixelSizeForLayoutSize(photoWidthDp),
        PixelRatio.getPixelSizeForLayoutSize(photoHeightDp),
      );
    }
    const sample = byId[dishId];
    return sample ? { item: sample } : undefined;
  }, [dish, dishId, photoWidthDp, photoHeightDp]);
};
