import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { CircleAlert, MapPin } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';
import { formatDistance } from '@/lib/address-format';
import type { AreaCardState } from '@/lib/address-form-state';

/**
 * The pinned spot as words, under the map: the area and city over the state
 * and PIN, with Change (place search). Says "Locating…" while a lookup runs,
 * offers Retry when one fails, and warns — without blocking — when the
 * kitchen doesn't deliver there.
 */
export const AreaCard = ({
  card,
  outOfZoneKm,
  approximate,
  onChange,
  onRetry,
}: {
  card: AreaCardState;
  /** The pin's distance when we don't deliver there; null otherwise. */
  outOfZoneKm: number | null;
  approximate: boolean;
  onChange: () => void;
  onRetry: () => void;
}) => (
  <View className="mt-3.5 mb-4.5 gap-2">
    <View className="flex-row items-start gap-2.5 rounded-lg border border-card-hairline bg-surface px-3.5 py-3">
      <View className="mt-0.5">
        <Icon icon={MapPin} className="text-ember" size={17} strokeWidth={2} />
      </View>

      <View className="flex-1">
        {card.kind === 'locating' ? (
          <Text variant="fine" tone="muted" weight="600">
            Locating…
          </Text>
        ) : card.kind === 'failed' ? (
          <View className="gap-1">
            <Text variant="fine" tone="ink-soft" weight="600">
              {card.message}
            </Text>
            <TouchableOpacity
              onPress={onRetry}
              accessibilityRole="button"
              hitSlop={8}
              className="self-start"
            >
              <Text variant="micro" tone="ember" weight="800">
                Retry
              </Text>
            </TouchableOpacity>
          </View>
        ) : card.kind === 'unnamed' ? (
          <Text variant="fine" tone="ink-soft" weight="600">
            We couldn't name this spot, add the details below
          </Text>
        ) : card.kind === 'unset' ? (
          <Text variant="fine" tone="ink-soft" weight="600">
            Move the map to your spot, or tap Locate me
          </Text>
        ) : (
          <>
            <Text variant="fine" weight="800" numberOfLines={2}>
              {card.title}
            </Text>
            {card.subtitle ? (
              <Text variant="micro" tone="label" weight="500" className="mt-1">
                {card.subtitle}
              </Text>
            ) : null}
          </>
        )}
      </View>

      <TouchableOpacity
        onPress={onChange}
        accessibilityRole="button"
        accessibilityLabel="Change location"
        hitSlop={8}
      >
        <Text variant="micro" tone="ember" weight="700">
          Change
        </Text>
      </TouchableOpacity>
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

    {approximate ? (
      <View className="rounded-md bg-sunken px-3 py-2">
        <Text variant="micro" tone="ink-soft" weight="600">
          Precise location is off, so move the map to your exact spot.
        </Text>
      </View>
    ) : null}
  </View>
);
