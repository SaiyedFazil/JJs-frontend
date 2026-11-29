import React, { memo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Heart } from 'lucide-react-native';
import type { MenuItem } from '@/types/menu.types';
import {
  Icon,
  ImageTile,
  QuantityStepper,
  Text,
  VegBadge,
} from '@/components/ui';

/** The same rule as the home screen's bestseller rail: a tag, not a hardcoded list. */
const isBestseller = (item: MenuItem) => item.tags.includes('bestseller');

/**
 * One saved dish: copy on the left, photo on the right with the stepper
 * overlapping its lower edge, and a filled heart on the photo that removes
 * the dish. The copy and the photo open the dish's page.
 *
 * Today's Menu row, kept here on the sample `MenuItem` while the Menu moves
 * to the real API: the Favourites API step merges the two rows back together.
 * No rating and no Half/Full line, as on the Menu. Memoised, with the item
 * passed back through the callbacks, so a cart change re-renders only the
 * row whose quantity moved.
 */
export const FavouriteRow = memo(
  ({
    item,
    quantity,
    onAdd,
    onRemove,
    onOpen,
    onUnfavourite,
  }: {
    item: MenuItem;
    quantity: number;
    onAdd: (item: MenuItem) => void;
    onRemove: (item: MenuItem) => void;
    onOpen: (item: MenuItem) => void;
    onUnfavourite?: (item: MenuItem) => void;
  }) => {
    const soldOut = !!item.soldOut;

    return (
      <View className="flex-row items-start gap-md">
        <TouchableOpacity
          onPress={() => onOpen(item)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, view details`}
          className="flex-1 gap-1.5"
        >
          <View className="flex-row items-center gap-sm">
            <VegBadge isVeg={item.veg} />
            {isBestseller(item) ? (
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
            {item.name}
          </Text>

          <Text variant="body" weight="800" tone={soldOut ? 'label' : 'ink'}>
            {item.mrp ? `MRP ₹${item.base}` : `₹${item.base}`}
          </Text>

          {item.desc ? (
            <Text variant="fine" tone="muted" numberOfLines={2}>
              {item.desc}
            </Text>
          ) : null}
        </TouchableOpacity>

        <View className="w-28 items-center">
          {/* A second target for the same page, so screen readers skip it. */}
          <TouchableOpacity
            onPress={() => onOpen(item)}
            activeOpacity={0.85}
            accessible={false}
            className="w-28 h-24 rounded-lg overflow-hidden border border-hairline"
          >
            <ImageTile
              categoryId={item.cat}
              source={item.image}
              emojiSize={30}
            />
            {soldOut ? (
              <View className="absolute inset-0 bg-scrim items-center justify-center">
                <Text variant="caption" tone="on-ember">
                  SOLD OUT
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>

          {/* A filled heart on the photo removes the dish. */}
          {onUnfavourite ? (
            <TouchableOpacity
              onPress={() => onUnfavourite(item)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${item.name} from favourites`}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="absolute top-1.5 right-1.5 w-8 h-8 rounded-pill bg-surface items-center justify-center shadow-e2"
            >
              <Icon
                icon={Heart}
                className="text-ember"
                size={16}
                fill="currentColor"
                strokeWidth={2}
              />
            </TouchableOpacity>
          ) : null}

          {/* Overlaps the photo's lower edge, as in FoodCard's list layout. */}
          {soldOut ? null : (
            <View className="-mt-5">
              <QuantityStepper
                quantity={quantity}
                onAdd={() => onAdd(item)}
                onRemove={() => onRemove(item)}
                variant="outline"
              />
            </View>
          )}
        </View>
      </View>
    );
  },
);

FavouriteRow.displayName = 'FavouriteRow';
