import React, { memo, useContext, useEffect } from 'react';
import { TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import type { Dish } from '@/types/menu.types';
import { QuantityStepper, Text, VegBadge } from '@/components/ui';
import { DishPrice } from '@/components/custom/DishPrice';
import { tileKeyFor } from '@/constants/category-tiles';
import { rupees } from '@/lib/dish-pricing';
import { PhotoWindowContext } from '../hooks/use-photo-window';
import { LazyDishPhoto } from './LazyDishPhoto';

/** The photo box, in dp: `w-28 h-24`. */
const PHOTO_WIDTH = 112;
const PHOTO_HEIGHT = 96;

/**
 * One dish on the menu: copy on the left, photo on the right with the
 * stepper overlapping its lower edge (the FoodCard list layout). The copy and
 * the photo open the dish's page; the stepper stays a target of its own.
 *
 * A sold-out dish keeps its place, greyed, with the photo veiled and no
 * stepper — it still opens its page. The row tells the photo window where it
 * sits in its group (`groupId`), so its photo mounts as it nears the screen.
 *
 * Memoised, with the dish passed back through the callbacks, so a cart
 * change re-renders only the row whose quantity moved.
 */
export const MenuRow = memo(
  ({
    dish,
    groupId,
    quantity,
    onAdd,
    onRemove,
    onOpen,
  }: {
    dish: Dish;
    /** The section's id, or 'search' in the search results. */
    groupId: string;
    quantity: number;
    onAdd: (dish: Dish) => void;
    onRemove: (dish: Dish) => void;
    onOpen: (dish: Dish) => void;
  }) => {
    const photoWindow = useContext(PhotoWindowContext);
    const soldOut = !dish.isAvailable;

    useEffect(
      () => () => photoWindow?.removeRow(dish.id),
      [photoWindow, dish.id],
    );

    const handleLayout = (e: LayoutChangeEvent) => {
      const { y, height } = e.nativeEvent.layout;
      photoWindow?.setRow(dish.id, groupId, y, height);
    };

    return (
      <View onLayout={handleLayout} className="flex-row items-start gap-md">
        <TouchableOpacity
          onPress={() => onOpen(dish)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${dish.name}, ${rupees(dish.price)}${
            soldOut ? ', sold out' : ''
          }, view details`}
          className="flex-1 gap-1.5"
        >
          <View className="flex-row items-center gap-sm">
            <VegBadge isVeg={dish.isVeg} />
            {dish.isBestseller ? (
              <View className="bg-ember-tint rounded-sm px-1.5 py-0.5">
                <Text variant="micro" tone="ember-pressed" weight="800">
                  BESTSELLER
                </Text>
              </View>
            ) : null}
          </View>

          <Text
            variant="item"
            weight="700"
            tone={soldOut ? 'label' : 'ink'}
            numberOfLines={2}
          >
            {dish.name}
          </Text>

          <DishPrice price={dish.price} mrp={dish.mrp} dimmed={soldOut} />

          {dish.description ? (
            <Text variant="fine" tone="muted" numberOfLines={2}>
              {dish.description}
            </Text>
          ) : null}
        </TouchableOpacity>

        <View className="w-28 items-center">
          {/* A second target for the same page, so screen readers skip it. */}
          <TouchableOpacity
            onPress={() => onOpen(dish)}
            activeOpacity={0.85}
            accessible={false}
            className="w-28 h-24 rounded-lg overflow-hidden border border-hairline"
          >
            <LazyDishPhoto
              dishId={dish.id}
              image={dish.image}
              tileKey={tileKeyFor(dish.categoryName)}
              widthDp={PHOTO_WIDTH}
              heightDp={PHOTO_HEIGHT}
              isSoldOut={soldOut}
            />
          </TouchableOpacity>

          {/* Overlaps the photo's lower edge, as in FoodCard's list layout. */}
          {soldOut ? null : (
            <View className="-mt-5">
              <QuantityStepper
                quantity={quantity}
                onAdd={() => onAdd(dish)}
                onRemove={() => onRemove(dish)}
                variant="outline"
              />
            </View>
          )}
        </View>
      </View>
    );
  },
);

MenuRow.displayName = 'MenuRow';
