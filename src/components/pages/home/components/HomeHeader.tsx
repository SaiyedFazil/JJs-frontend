import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, ChevronDown } from 'lucide-react-native';
import { Text, SearchButton, RadialGlow, Icon } from '@/components/ui';
import { homeHeaderCopy } from '@/lib/address-format';
import type { CurrentAddress } from '@/types/address.types';

export const HomeHeader = ({
  current,
  onPressAddress,
  onSearch,
  onNotifications,
  hasUnread = true,
}: {
  /** The address the kitchen will deliver to, from the saved list. */
  current: CurrentAddress;
  /** Opens the address list. */
  onPressAddress: () => void;
  onSearch?: () => void;
  /** A placeholder until notifications exist: the screen says so. */
  onNotifications?: () => void;
  hasUnread?: boolean;
}) => {
  const insets = useSafeAreaInsets();
  const { caption, line, tone } = homeHeaderCopy(current);

  return (
    <View
      style={{ paddingTop: insets.top + 16 }}
      className="relative overflow-hidden bg-hero px-md pb-md gap-md"
    >
      {/* Bleeds past the top-right corner, as in the design. */}
      <RadialGlow size={240} style={styles.glow} />

      <View className="flex-row items-center justify-between">
        <TouchableOpacity
          onPress={onPressAddress}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Change delivery address. ${caption}, ${line}`}
          className="shrink"
        >
          <Text variant="caption" tone={tone === 'alert' ? 'chili' : 'ember'}>
            {caption}
          </Text>
          <View className="flex-row items-center gap-xs mt-xs">
            <Text
              variant="item"
              tone={tone === 'quiet' ? 'hero-muted' : 'on-hero'}
              numberOfLines={1}
              className="max-w-56"
            >
              {line}
            </Text>
            <Icon
              icon={ChevronDown}
              className="text-hero-muted"
              size={15}
              strokeWidth={2.4}
            />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onNotifications}
          accessibilityRole="button"
          accessibilityLabel={
            hasUnread ? 'Notifications, unread' : 'Notifications'
          }
          className="w-10 h-10 rounded-md bg-hero-surface items-center justify-center"
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
        >
          <Icon
            icon={Bell}
            className="text-hero-foreground"
            size={19}
            strokeWidth={1.9}
          />
          {hasUnread ? (
            <View className="absolute top-2 right-2 w-2 h-2 rounded-pill bg-ember border border-hero-surface" />
          ) : null}
        </TouchableOpacity>
      </View>

      <SearchButton onPress={onSearch} />
    </View>
  );
};

/** Layout-only: the glow bleeds past the header's top-right corner by design. */
const styles = StyleSheet.create({
  glow: { top: -90, right: -50 },
});
