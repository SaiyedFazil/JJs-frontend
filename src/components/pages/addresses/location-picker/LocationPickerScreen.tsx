import React, { useCallback, useState } from 'react';
import { BackHandler, Keyboard, StatusBar, View } from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PlaceSuggestion } from '@/types/address.types';
import type { MainStackParamList } from '@/types/navigation.types';
import { LocationPermissionSheet } from '../components/LocationPermissionSheet';
import { ConfirmLocationCard } from './components/ConfirmLocationCard';
import { PinMap } from './components/PinMap';
import { PlaceSearchPage } from './components/PlaceSearchPage';
import { SearchLauncher } from './components/SearchLauncher';
import { useLocationPicker } from './hooks/use-location-picker';

/**
 * The first step of adding an address: a full map under a fixed pin, search
 * across the top — opening its own page — and the spot in words at the
 * bottom with "Confirm & proceed", which opens the form there.
 */
export const LocationPickerScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<MainStackParamList, 'LocationPicker'>>();
  const insets = useSafeAreaInsets();
  const picker = useLocationPicker(route.params);
  const { search } = picker;
  const { setQuery } = search;
  const [isSearching, setSearching] = useState(
    Boolean(route.params?.focusSearch),
  );

  // A light map and a light search page under a translucent status bar.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('dark-content');
    }, []),
  );

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setQuery('');
    setSearching(false);
  }, [setQuery]);

  // Android back closes the search page first, then leaves.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!isSearching) return false;
        closeSearch();
        return true;
      });
      return () => sub.remove();
    }, [closeSearch, isSearching]),
  );

  /** A result opens on the map; one that can't be opened keeps the page up. */
  const handlePick = async (suggestion: PlaceSuggestion) => {
    if (await picker.pickSuggestion(suggestion)) closeSearch();
  };

  return (
    <View className="flex-1 bg-canvas">
      <PinMap
        ref={picker.mapRef}
        initialCenter={picker.initialView.center}
        initialDelta={picker.initialView.delta}
        findingYou={
          picker.isFindingYou ? { onSkip: picker.stopLocating } : null
        }
        onSettled={picker.onMapSettled}
        onDragStart={picker.onDragStart}
        isLocating={picker.locateFlow.isLocating}
        onLocateMe={picker.locateFlow.start}
        topBar={
          <SearchLauncher
            onBack={navigation.goBack}
            onOpen={() => setSearching(true)}
          />
        }
      />

      <ConfirmLocationCard
        card={picker.card}
        formattedAddress={picker.formattedAddress}
        outOfZoneKm={picker.outOfZoneKm}
        approximate={picker.approximate}
        canConfirm={picker.canConfirm}
        bottomInset={insets.bottom}
        onRetry={picker.retryLookup}
        onConfirm={picker.confirm}
      />

      {isSearching ? (
        <PlaceSearchPage
          query={search.query}
          onChangeQuery={setQuery}
          state={search.state}
          pickingId={picker.pickingId}
          onPick={handlePick}
          onRetry={search.retry}
          onClose={closeSearch}
        />
      ) : null}

      {picker.locateFlow.sheet ? (
        <LocationPermissionSheet {...picker.locateFlow.sheet} />
      ) : null}
    </View>
  );
};
