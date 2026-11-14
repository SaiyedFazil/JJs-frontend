import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Skeleton } from 'heroui-native';
import { CircleAlert, MapPin } from 'lucide-react-native';
import { Button, Icon, Text } from '@/components/ui';
import { formatDistance } from '@/lib/address-format';
import type { AreaCardState } from '@/lib/address-form-state';

/** Title and address take the same room whatever state the card is in, so the map doesn't jump. */
const DETAILS_MIN_HEIGHT = 58;

/** The spot under the pin, in words: what the card says in each state. */
const Details = ({
  card,
  formattedAddress,
  onRetry,
}: {
  card: AreaCardState;
  formattedAddress: string | null;
  onRetry: () => void;
}) => {
  switch (card.kind) {
    case 'locating':
      // The title and address, in outline, until the lookup answers.
      return (
        <View
          accessible
          accessibilityLabel="Finding your address"
          className="gap-2"
        >
          <Skeleton className="h-4 w-2/3 rounded-sm" />
          <Skeleton className="h-3 w-full rounded-sm" />
          <Skeleton className="h-3 w-4/5 rounded-sm" />
        </View>
      );
    case 'unset':
      return (
        <>
          <Text variant="body" weight="800">
            Where should we deliver?
          </Text>
          <Text variant="fine" tone="ink-soft" weight="500" className="mt-1">
            Move the map to your spot, search for it, or tap Locate me
          </Text>
        </>
      );
    case 'failed':
      return (
        <>
          <Text variant="body" weight="800">
            Pinned location
          </Text>
          <View className="mt-1 flex-row items-center gap-2">
            <Text
              variant="fine"
              tone="ink-soft"
              weight="500"
              numberOfLines={2}
              className="flex-1"
            >
              {card.message}
            </Text>
            <TouchableOpacity
              onPress={onRetry}
              accessibilityRole="button"
              accessibilityLabel="Retry address lookup"
              hitSlop={8}
            >
              <Text variant="fine" tone="ember" weight="800">
                Retry
              </Text>
            </TouchableOpacity>
          </View>
        </>
      );
    case 'unnamed':
      return (
        <>
          <Text variant="body" weight="800">
            Pinned location
          </Text>
          <Text variant="fine" tone="ink-soft" weight="500" className="mt-1">
            We couldn't name this spot. You can add the details next.
          </Text>
        </>
      );
    case 'place':
      return (
        <>
          <Text variant="body" weight="800" numberOfLines={1}>
            {card.title}
          </Text>
          {formattedAddress || card.subtitle ? (
            <Text
              variant="fine"
              tone="ink-soft"
              weight="500"
              numberOfLines={2}
              className="mt-1"
            >
              {formattedAddress || card.subtitle}
            </Text>
          ) : null}
        </>
      );
  }
};

/**
 * The map picker's footer: the spot under the pin as words, a warning when
 * the kitchen doesn't deliver there (it can still be saved, never chosen),
 * and "Confirm & proceed", which waits until the map is at rest and the
 * lookup has answered.
 */
export const ConfirmLocationCard = ({
  card,
  formattedAddress,
  outOfZoneKm,
  approximate,
  canConfirm,
  bottomInset,
  onRetry,
  onConfirm,
}: {
  card: AreaCardState;
  formattedAddress: string | null;
  /** The pin's distance when we don't deliver there; null otherwise. */
  outOfZoneKm: number | null;
  approximate: boolean;
  canConfirm: boolean;
  bottomInset: number;
  onRetry: () => void;
  onConfirm: () => void;
}) => (
  // Layout-only: the gesture-bar inset is a runtime value.
  <View
    style={[styles.card, { paddingBottom: bottomInset + 16 }]}
    className="-mt-4 rounded-t-sheet bg-surface shadow-e3"
  >
    <Text variant="micro" tone="label" weight="700">
      DELIVERY LOCATION
    </Text>

    <View className="mt-3 flex-row items-start gap-3">
      <View className="h-10 w-10 items-center justify-center rounded-md bg-ember-tint">
        <Icon
          icon={MapPin}
          className="text-ember"
          size={20}
          strokeWidth={2.2}
        />
      </View>
      <View
        style={styles.details}
        accessibilityLiveRegion="polite"
        className="flex-1 justify-center"
      >
        <Details
          card={card}
          formattedAddress={formattedAddress}
          onRetry={onRetry}
        />
      </View>
    </View>

    {outOfZoneKm !== null ? (
      <View className="mt-3 flex-row items-center gap-2 rounded-md bg-tile-chili px-3 py-2">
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

    {approximate ? (
      <View className="mt-3 rounded-md bg-sunken px-3 py-2">
        <Text variant="micro" tone="ink-soft" weight="600">
          Precise location is off, so move the map to your exact spot.
        </Text>
      </View>
    ) : null}

    <Button
      label="Confirm & proceed"
      onPress={onConfirm}
      isDisabled={!canConfirm}
      className="mt-4"
    />
  </View>
);

/** Layout-only: the card's padding, and the details' steady height. */
const styles = StyleSheet.create({
  card: { paddingHorizontal: 18, paddingTop: 18 },
  details: { minHeight: DETAILS_MIN_HEIGHT },
});
