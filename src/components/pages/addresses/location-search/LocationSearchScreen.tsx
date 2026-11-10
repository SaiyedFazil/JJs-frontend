import React, { useCallback, useState } from 'react';
import {
  FlatList,
  StatusBar,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner } from 'heroui-native';
import { ChevronLeft, Search, X } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';
import { PillButton } from '@/components/custom/PillButton';
import { useAppToast } from '@/hooks/use-app-toast';
import { errorMessage, errorStatus } from '@/lib/api/api-error';
import type { PlaceSuggestion } from '@/types/address.types';
import type { MainStackParamList } from '@/types/navigation.types';
import { AddressActionRow } from '../components/AddressActionRow';
import { LocationPermissionSheet } from '../components/LocationPermissionSheet';
import { useLocationFlow } from '../hooks/use-location-flow';
import { SuggestionRow } from './components/SuggestionRow';
import { usePlaceSearch } from './hooks/use-place-search';

type Navigation = NativeStackNavigationProp<
  MainStackParamList,
  'LocationSearch'
>;

const Notice = ({ children }: { children: string }) => (
  <Text variant="body" tone="muted" className="px-6 py-10 text-center">
    {children}
  </Text>
);

/**
 * Place search (spec section 3). From the list, a pick opens the form at that
 * place, replacing this screen, so back from the form returns to the list.
 * From the form's Change, a pick goes back to the form, which moves its map.
 */
export const LocationSearchScreen = () => {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<RouteProp<MainStackParamList, 'LocationSearch'>>();
  const insets = useSafeAreaInsets();
  const toast = useAppToast();
  const fromList = route.params.returnTo === 'list';

  const { query, setQuery, state, retry, pick } = usePlaceSearch();
  const [pickingId, setPickingId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('dark-content');
    }, []),
  );

  const location = useLocationFlow({
    onFix: fix =>
      navigation.replace('AddressForm', {
        start: { kind: 'fix', at: fix.at, approximate: fix.approximate },
      }),
    onManual: () =>
      navigation.replace('AddressForm', { start: { kind: 'fallback' } }),
  });

  const enterManually = () => {
    if (fromList) {
      navigation.replace('AddressForm', { start: { kind: 'fallback' } });
    } else {
      navigation.goBack();
    }
  };

  const handlePick = async (suggestion: PlaceSuggestion) => {
    if (pickingId) return;
    setPickingId(suggestion.placeId);
    try {
      const picked = await pick(suggestion);
      if (fromList) {
        navigation.replace('AddressForm', { picked });
      } else {
        // Merged into the form's own params, so an edit keeps its addressId.
        navigation.popTo('AddressForm', { picked }, { merge: true });
      }
    } catch (error) {
      if (errorStatus(error) === 404) {
        toast.error("That place couldn't be found", 'Search again.');
      } else {
        toast.error(
          "Couldn't open that place",
          errorMessage(error, 'Please try again.'),
        );
      }
      setPickingId(null);
    }
  };

  const body = (() => {
    switch (state.kind) {
      case 'hint':
        return <Notice>Type at least 3 letters</Notice>;
      case 'loading':
        return (
          <View className="items-center py-8">
            <Spinner size="md" />
          </View>
        );
      case 'empty':
        return <Notice>No places found, try a nearby landmark</Notice>;
      case 'error':
        return (
          <View className="items-center gap-3 px-6 py-10">
            <Text variant="body" tone="ink-soft" className="text-center">
              {state.message}
            </Text>
            <View className="flex-row gap-2.5">
              <PillButton label="Retry" onPress={retry} />
              <PillButton
                label="Enter address manually"
                variant="outline"
                onPress={enterManually}
              />
            </View>
          </View>
        );
      case 'results':
        return (
          <FlatList
            data={state.items}
            keyExtractor={item => item.placeId}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <SuggestionRow
                suggestion={item}
                isPicking={pickingId === item.placeId}
                isDisabled={pickingId !== null}
                onPress={() => handlePick(item)}
              />
            )}
          />
        );
    }
  })();

  return (
    <View className="flex-1 bg-canvas">
      <View className="border-b border-card-hairline bg-surface">
        {/* Layout-only: the status-bar inset is a runtime value. */}
        <View style={{ height: insets.top }} />
        <View className="flex-row items-center gap-3 px-4.5 pt-2 pb-3">
          <TouchableOpacity
            onPress={navigation.goBack}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="h-9.5 w-9.5 items-center justify-center rounded-md border border-card-hairline bg-surface"
          >
            <Icon
              icon={ChevronLeft}
              className="text-ink-strong"
              size={19}
              strokeWidth={2}
            />
          </TouchableOpacity>
          <View className="h-11 flex-1 flex-row items-center gap-2.5 rounded-md bg-sunken px-3.5">
            <Icon
              icon={Search}
              className="text-muted"
              size={18}
              strokeWidth={2}
            />
            <TextInput
              value={query}
              onChangeText={setQuery}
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
                onPress={() => setQuery('')}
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
      </View>

      {fromList ? (
        <View className="px-4 pt-3.5">
          <AddressActionRow
            variant="location"
            onPress={location.start}
            isBusy={location.isLocating}
          />
        </View>
      ) : null}

      <View className="flex-1">{body}</View>

      {location.sheet ? <LocationPermissionSheet {...location.sheet} /> : null}
    </View>
  );
};
