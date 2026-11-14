import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { ChevronLeft, Search } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';

/**
 * The map's top bar: back, and what looks like the search field — a tap
 * opens the full search page, so typing never happens over the map.
 */
export const SearchLauncher = ({
  onBack,
  onOpen,
}: {
  onBack: () => void;
  onOpen: () => void;
}) => (
  <View pointerEvents="box-none" className="flex-row items-center gap-2.5">
    <TouchableOpacity
      onPress={onBack}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      className="h-11 w-11 items-center justify-center rounded-md bg-surface shadow-e2"
    >
      <Icon
        icon={ChevronLeft}
        className="text-ink-strong"
        size={20}
        strokeWidth={2.2}
      />
    </TouchableOpacity>

    <TouchableOpacity
      onPress={onOpen}
      activeOpacity={0.9}
      accessibilityRole="search"
      accessibilityLabel="Search for area, street name"
      className="h-11 flex-1 flex-row items-center gap-2.5 rounded-md bg-surface px-3.5 shadow-e2"
    >
      <Icon icon={Search} className="text-muted" size={18} strokeWidth={2} />
      <Text variant="fine" tone="muted" weight="600">
        Search for area, street name…
      </Text>
    </TouchableOpacity>
  </View>
);
