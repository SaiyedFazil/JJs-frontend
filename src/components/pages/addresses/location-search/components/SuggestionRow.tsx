import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Spinner } from 'heroui-native';
import { MapPin } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';
import { formatDistance } from '@/lib/address-format';
import type { PlaceSuggestion } from '@/types/address.types';

/** One search result: the place in bold, where it is below, and its distance from the kitchen. */
export const SuggestionRow = ({
  suggestion,
  isPicking,
  isDisabled,
  onPress,
}: {
  suggestion: PlaceSuggestion;
  isPicking: boolean;
  isDisabled: boolean;
  onPress: () => void;
}) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={isDisabled}
    activeOpacity={0.8}
    accessibilityRole="button"
    accessibilityLabel={[suggestion.primaryText, suggestion.secondaryText]
      .filter(Boolean)
      .join(', ')}
    className="flex-row items-center gap-3 border-b border-row-divider px-4.5 py-3.5"
  >
    <View className="h-9 w-9 items-center justify-center rounded-md bg-sunken">
      {isPicking ? (
        <Spinner size="sm" />
      ) : (
        <Icon icon={MapPin} className="text-muted" size={17} strokeWidth={2} />
      )}
    </View>
    <View className="flex-1">
      <Text variant="body" weight="700" numberOfLines={1}>
        {suggestion.primaryText}
      </Text>
      {suggestion.secondaryText ? (
        <Text variant="fine" tone="muted" weight="500" numberOfLines={1}>
          {suggestion.secondaryText}
        </Text>
      ) : null}
    </View>
    {suggestion.distanceKm !== null ? (
      <Text variant="fine" tone="label" weight="600">
        {formatDistance(suggestion.distanceKm)}
      </Text>
    ) : null}
  </TouchableOpacity>
);
