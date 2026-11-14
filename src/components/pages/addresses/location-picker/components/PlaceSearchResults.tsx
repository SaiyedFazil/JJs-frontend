import React from 'react';
import { FlatList, View } from 'react-native';
import { Spinner } from 'heroui-native';
import { Text } from '@/components/ui';
import { PillButton } from '@/components/custom/PillButton';
import type { PlaceSuggestion } from '@/types/address.types';
import type { SearchState } from '../hooks/use-place-search';
import { SuggestionRow } from './SuggestionRow';

/**
 * What a place search has to show: nothing until the first letter,
 * then a spinner, the results, "no places", or the error with Retry.
 */
export const PlaceSearchResults = ({
  state,
  pickingId,
  onPick,
  onRetry,
}: {
  state: SearchState;
  /** The result being opened: its row spins and the others wait. */
  pickingId: string | null;
  onPick: (suggestion: PlaceSuggestion) => void;
  onRetry: () => void;
}) => {
  switch (state.kind) {
    case 'idle':
      return null;
    case 'loading':
      return (
        <View className="items-center py-8">
          <Spinner size="md" />
        </View>
      );
    case 'empty':
      return (
        <Text variant="body" tone="muted" className="px-6 py-10 text-center">
          No places found, try a nearby landmark
        </Text>
      );
    case 'error':
      return (
        <View className="items-center gap-3 px-6 py-10">
          <Text variant="body" tone="ink-soft" className="text-center">
            {state.message}
          </Text>
          <PillButton label="Retry" onPress={onRetry} />
        </View>
      );
    case 'results':
      return (
        <FlatList
          data={state.items}
          keyExtractor={item => item.placeId}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          renderItem={({ item }) => (
            <SuggestionRow
              suggestion={item}
              isPicking={pickingId === item.placeId}
              isDisabled={pickingId !== null}
              onPress={() => onPick(item)}
            />
          )}
        />
      );
  }
};
