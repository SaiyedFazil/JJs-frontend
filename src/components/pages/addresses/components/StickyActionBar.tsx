import React from 'react';
import { TouchableOpacity, View, type LayoutChangeEvent } from 'react-native';
import { Spinner } from 'heroui-native';
import type { LucideIcon } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';

/**
 * The white footer with one ember button — "Deliver to …" on the list and
 * "Save address" on the form — in the Cart's CheckoutBar look. A disabled bar
 * goes sand with a muted label, as the Cart's does. Owns the bottom inset so
 * the button never sits under the home indicator.
 */
export const StickyActionBar = ({
  label,
  icon,
  isDisabled = false,
  isLoading = false,
  bottomInset,
  onPress,
  onLayout,
}: {
  label: string;
  icon?: LucideIcon;
  isDisabled?: boolean;
  isLoading?: boolean;
  bottomInset: number;
  onPress: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
}) => {
  const inactive = isDisabled || isLoading;

  return (
    <View
      onLayout={onLayout}
      // Layout-only: the gesture-bar inset is a runtime value.
      style={{ paddingBottom: bottomInset + 16 }}
      className="border-t border-card-hairline bg-surface px-4 pt-3 shadow-e3"
    >
      <TouchableOpacity
        onPress={onPress}
        disabled={inactive}
        activeOpacity={0.9}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: inactive, busy: isLoading }}
        className={`h-13 flex-row items-center justify-center gap-2 rounded-lg ${
          isDisabled ? 'bg-sunken' : 'bg-ember shadow-ember-glow'
        }`}
      >
        {isLoading ? (
          <Spinner size="sm" />
        ) : icon && !isDisabled ? (
          <Icon
            icon={icon}
            className="text-on-ember"
            size={18}
            strokeWidth={2.2}
          />
        ) : null}
        <Text
          variant="body"
          weight="800"
          tone={isDisabled ? 'label' : 'on-ember'}
          numberOfLines={1}
        >
          {label}
        </Text>
      </TouchableOpacity>
    </View>
  );
};
