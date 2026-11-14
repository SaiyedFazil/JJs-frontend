import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PlaceSuggestion } from '@/types/address.types';
import type { SearchState } from '../hooks/use-place-search';
import { PlaceSearchBar } from './PlaceSearchBar';
import { PlaceSearchResults } from './PlaceSearchResults';

/**
 * The picker's search, as its own page over the map: blank until the first
 * letter, then the places as they're found. A pick closes it and moves the
 * map there; back closes it and leaves the map as it was.
 */
export const PlaceSearchPage = ({
  query,
  onChangeQuery,
  state,
  pickingId,
  onPick,
  onRetry,
  onClose,
}: {
  query: string;
  onChangeQuery: (query: string) => void;
  state: SearchState;
  /** The result being opened: its row spins and the others wait. */
  pickingId: string | null;
  onPick: (suggestion: PlaceSuggestion) => void;
  onRetry: () => void;
  onClose: () => void;
}) => {
  const insets = useSafeAreaInsets();

  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      exiting={FadeOut.duration(160)}
      style={StyleSheet.absoluteFill}
      className="bg-canvas"
    >
      <View className="border-b border-card-hairline bg-surface">
        {/* Layout-only: the status-bar inset is a runtime value. */}
        <View style={{ height: insets.top }} />
        <View className="px-4 pt-2 pb-3">
          <PlaceSearchBar
            query={query}
            onChangeQuery={onChangeQuery}
            onBack={onClose}
          />
        </View>
      </View>

      <View className="flex-1">
        <PlaceSearchResults
          state={state}
          pickingId={pickingId}
          onPick={onPick}
          onRetry={onRetry}
        />
      </View>
    </Animated.View>
  );
};
