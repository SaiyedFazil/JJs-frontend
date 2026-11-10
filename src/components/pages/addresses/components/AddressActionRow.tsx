import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Spinner } from 'heroui-native';
import { ChevronRight, LocateFixed, Plus } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';

/**
 * The two rows above the saved addresses, as designed: "Use current
 * location" (teal, with a chevron) and "Add new address" (a dashed ember row).
 * Each class is spelled out in full so Tailwind emits it.
 */
export const AddressActionRow = ({
  variant,
  onPress,
  isBusy = false,
}: {
  variant: 'location' | 'add';
  onPress: () => void;
  /** Finding the device: a spinner replaces the chevron, and taps wait. */
  isBusy?: boolean;
}) => {
  const isLocation = variant === 'location';
  const title = isLocation ? 'Use current location' : 'Add new address';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isBusy}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy: isBusy }}
      className={`flex-row items-center gap-3 rounded-lg bg-surface px-4 py-3.5 ${
        isLocation
          ? 'border border-card-hairline'
          : 'border border-dashed border-ember'
      }`}
    >
      <View
        className={`h-10 w-10 items-center justify-center rounded-md ${
          isLocation ? 'bg-tile-pool' : 'bg-ember-tint'
        }`}
      >
        {isLocation ? (
          <Icon
            icon={LocateFixed}
            className="text-info"
            size={20}
            strokeWidth={2}
          />
        ) : (
          <Icon
            icon={Plus}
            className="text-ember"
            size={20}
            strokeWidth={2.4}
          />
        )}
      </View>

      <View className="flex-1">
        <Text variant="body" weight="800" tone={isLocation ? 'info' : 'ember'}>
          {title}
        </Text>
        <Text variant="micro" tone="label" weight="500" className="mt-1">
          {isLocation
            ? 'Enable GPS for precise delivery'
            : 'Save home, office or anywhere else'}
        </Text>
      </View>

      {isBusy ? (
        <Spinner size="sm" />
      ) : isLocation ? (
        <Icon
          icon={ChevronRight}
          className="text-chevron"
          size={18}
          strokeWidth={2.2}
        />
      ) : null}
    </TouchableOpacity>
  );
};
