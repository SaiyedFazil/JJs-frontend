import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui';
import { discountPercent, rupees } from '@/lib/dish-pricing';

/**
 * A dish's price: the selling price, and — only when it sells below its MRP
 * — the MRP struck through and the saving as "N% OFF". Shared by the Menu's
 * rows and the dish page, so the two always agree.
 */
export const DishPrice = ({
  price,
  mrp,
  size = 'md',
  dimmed = false,
}: {
  price: number;
  mrp: number;
  /** 'md' on the menu row, 'lg' on the dish page. */
  size?: 'md' | 'lg';
  /** Greyed, for a dish that is sold out. */
  dimmed?: boolean;
}) => {
  const off = discountPercent(price, mrp);
  return (
    <View className="flex-row flex-wrap items-center gap-x-sm gap-y-1">
      <Text
        variant={size === 'lg' ? 'item' : 'body'}
        weight="800"
        tone={dimmed ? 'label' : 'ink'}
      >
        {rupees(price)}
      </Text>
      {off > 0 ? (
        <>
          <Text variant="fine" tone="muted" className="line-through">
            {rupees(mrp)}
          </Text>
          <Text variant="micro" tone={dimmed ? 'label' : 'veg'} weight="800">
            {`${off}% OFF`}
          </Text>
        </>
      ) : null}
    </View>
  );
};
