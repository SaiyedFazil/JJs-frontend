import React from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';
import { ChevronLeft, Search, X } from 'lucide-react-native';
import { Icon } from '@/components/ui';

/**
 * The search page's header row: back, then the search field — focused as the
 * page opens — with its clear button.
 */
export const PlaceSearchBar = ({
  query,
  onChangeQuery,
  onBack,
}: {
  query: string;
  onChangeQuery: (query: string) => void;
  onBack: () => void;
}) => (
  <View className="flex-row items-center gap-2.5">
    <TouchableOpacity
      onPress={onBack}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel="Close search"
      className="h-11 w-11 items-center justify-center rounded-md border border-card-hairline bg-surface"
    >
      <Icon
        icon={ChevronLeft}
        className="text-ink-strong"
        size={20}
        strokeWidth={2.2}
      />
    </TouchableOpacity>

    <View className="h-11 flex-1 flex-row items-center gap-2.5 rounded-md bg-sunken px-3.5">
      <Icon icon={Search} className="text-muted" size={18} strokeWidth={2} />
      <TextInput
        value={query}
        onChangeText={onChangeQuery}
        placeholder="Search for area, street name…"
        accessibilityLabel="Search for area, street name"
        autoFocus
        autoCorrect={false}
        returnKeyType="search"
        className="flex-1 font-jakarta-600 text-fine text-ink-strong p-0"
        placeholderTextColorClassName="text-muted"
        cursorColorClassName="text-ember"
        selectionColorClassName="text-ember"
      />
      {query ? (
        <TouchableOpacity
          onPress={() => onChangeQuery('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={10}
          className="h-5.5 w-5.5 items-center justify-center rounded-pill bg-border-strong"
        >
          <Icon
            icon={X}
            className="text-ink-soft"
            size={12}
            strokeWidth={2.6}
          />
        </TouchableOpacity>
      ) : null}
    </View>
  </View>
);
