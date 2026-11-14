import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { CircleAlert, MapPin, Map as MapIcon } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';
import { formatDistance } from '@/lib/address-format';
import type { AreaCardState } from '@/lib/address-form-state';

/**
 * The delivery location at the top of the form. Its header holds Change,
 * which opens the map picker, so the area and the full address below get the
 * card's whole width. An old address saved without a pin says so and offers
 * "Set on map". Warns — without blocking — when the kitchen doesn't deliver
 * there.
 */
export const AreaCard = ({
  card,
  formattedAddress,
  outOfZoneKm,
  onChange,
}: {
  card: AreaCardState;
  formattedAddress: string | null;
  /** The pin's distance when we don't deliver there; null otherwise. */
  outOfZoneKm: number | null;
  onChange: () => void;
}) => {
  const isUnset = card.kind === 'unset';
  const title =
    card.kind === 'place'
      ? card.title
      : isUnset
        ? 'Location not set'
        : 'Pinned location';
  const detail = isUnset
    ? 'Set it on the map so we can deliver here'
    : formattedAddress ||
      (card.kind === 'place' ? card.subtitle : '') ||
      'Add the details below';

  return (
    <View className="mt-3.5 mb-4.5 gap-2">
      <View
        style={styles.card}
        className="rounded-lg border border-card-hairline bg-surface"
      >
        <View className="flex-row items-center justify-between">
          <Text variant="micro" tone="label" weight="700">
            DELIVERY LOCATION
          </Text>
          <TouchableOpacity
            onPress={onChange}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={
              isUnset ? 'Set location on map' : 'Change location'
            }
            hitSlop={8}
            className="flex-row items-center gap-1.5 rounded-pill border border-ember bg-ember-tint px-3 py-1.5"
          >
            <Icon
              icon={MapIcon}
              className="text-ember"
              size={14}
              strokeWidth={2.4}
            />
            <Text variant="micro" tone="ember" weight="800">
              {isUnset ? 'Set on map' : 'Change'}
            </Text>
          </TouchableOpacity>
        </View>

        <View className="mt-3 flex-row items-start gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-md bg-ember-tint">
            <Icon
              icon={MapPin}
              className="text-ember"
              size={20}
              strokeWidth={2.2}
            />
          </View>
          <View className="flex-1">
            <Text variant="body" weight="800" numberOfLines={2}>
              {title}
            </Text>
            <Text
              variant="fine"
              tone="ink-soft"
              weight="500"
              numberOfLines={3}
              className="mt-0.5"
            >
              {detail}
            </Text>
          </View>
        </View>
      </View>

      {outOfZoneKm !== null ? (
        <View className="flex-row items-center gap-2 rounded-md bg-tile-chili px-3 py-2">
          <Icon
            icon={CircleAlert}
            className="text-chili"
            size={14}
            strokeWidth={2.2}
          />
          <Text variant="micro" tone="chili" weight="700" className="flex-1">
            {`We don't deliver here yet · ${formatDistance(outOfZoneKm)} away`}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

/** Layout-only: the card's padding. */
const styles = StyleSheet.create({
  card: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 },
});
