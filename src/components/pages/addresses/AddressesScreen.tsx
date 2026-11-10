import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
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
import { ChevronLeft, MapPin, Search, Trash2 } from 'lucide-react-native';
import {
  EmptyState,
  ErrorState,
  Icon,
  SkeletonCard,
  Text,
  Toast,
} from '@/components/ui';
import { ConfirmDialog } from '@/components/custom/ConfirmDialog';
import { useAddresses, useAddressMutations } from '@/hooks/use-addresses';
import { useRouteToast } from '@/hooks/use-route-toast';
import {
  addressTitle,
  deliveryStatusOf,
  reconcileChoice,
} from '@/lib/address-format';
import { useAuthStore } from '@/store/auth.store';
import type { Address } from '@/types/address.types';
import type { MainStackParamList } from '@/types/navigation.types';
import { AddressActionRow } from './components/AddressActionRow';
import { AddressCard } from './components/AddressCard';
import { LocationPermissionSheet } from './components/LocationPermissionSheet';
import { StickyActionBar } from './components/StickyActionBar';
import { useLocationFlow } from './hooks/use-location-flow';
import { useReturnToOrigin } from './hooks/use-return-to-origin';

type Navigation = NativeStackNavigationProp<MainStackParamList, 'Addresses'>;

const TOAST_MS = 1900;
/** Clearance between the floating toast and the sticky bar it floats over. */
const TOAST_GAP = 12;

/**
 * "Select delivery address" (spec section 1; design: Addresses.dc.html).
 *
 * Tapping a card chooses it here; "Deliver to …" commits it as the server's
 * default — which is the customer's address everywhere — and goes back to
 * wherever the list was opened from. An address we can't deliver to can be
 * edited or deleted but never chosen, and the app never moves the default
 * on its own.
 */
export const AddressesScreen = () => {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<RouteProp<MainStackParamList, 'Addresses'>>();
  const insets = useSafeAreaInsets();
  const from = route.params.from;

  const ownPhone = useAuthStore(s => s.user?.phoneNumber ?? '');
  const { data: list, isPending, isError, refetch } = useAddresses();
  const { makeDefault, remove } = useAddressMutations();
  const returnToOrigin = useReturnToOrigin(from);

  const [chosenId, setChosenId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Address | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [barHeight, setBarHeight] = useState(0);

  // A white top bar on the cream canvas keeps the status-bar glyphs dark.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('dark-content');
    }, []),
  );

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  // "Address saved" / "Address updated" arrive from the form.
  useRouteToast(showToast);

  // A tapped card survives a refetch while it is still deliverable; an
  // untapped one is only the preselection, so it follows the default (a new
  // address saved on the form becomes the default, and this list must show it).
  const wasTapped = useRef(false);
  useEffect(() => {
    if (list) {
      setChosenId(current => reconcileChoice(current, list, wasTapped.current));
    }
  }, [list]);

  const location = useLocationFlow({
    onFix: fix =>
      navigation.navigate('AddressForm', {
        start: { kind: 'fix', at: fix.at, approximate: fix.approximate },
      }),
    onManual: () =>
      navigation.navigate('AddressForm', { start: { kind: 'fallback' } }),
  });

  const addNew = () =>
    navigation.navigate('AddressForm', { start: { kind: 'device' } });

  const handleCardPress = (address: Address) => {
    const status = deliveryStatusOf(address);
    if (status === 'deliverable') {
      wasTapped.current = true;
      setChosenId(address.id);
    } else if (status === 'out-of-zone') {
      showToast(`We don't deliver to ${addressTitle(address)} yet`);
    } else {
      showToast('Pin this address on the map to deliver here');
    }
  };

  const chosen = list?.find(a => a.id === chosenId) ?? null;

  const handleDeliver = () => {
    if (!chosen) return;
    if (chosen.isDefault) {
      returnToOrigin();
      return;
    }
    makeDefault.mutate(chosen.id);
    returnToOrigin(`Delivering to ${addressTitle(chosen)}`);
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    remove.mutate(pendingDelete.id);
    setPendingDelete(null);
    showToast('Address deleted');
  };

  const hasAddresses = Boolean(list && list.length > 0);

  const content = (() => {
    if (!list && isPending) {
      return <SkeletonCard count={3} />;
    }
    if (!list && isError) {
      return (
        <View className="py-10">
          <ErrorState
            title="Couldn't load your addresses"
            message="Check your connection and try again."
            onRetry={() => refetch()}
          />
        </View>
      );
    }
    if (!list || list.length === 0) {
      return (
        <View className="py-10">
          <EmptyState
            icon={
              <View className="mb-2 h-22 w-22 items-center justify-center rounded-pill bg-sunken">
                <Icon
                  icon={MapPin}
                  className="text-empty-glyph"
                  size={42}
                  strokeWidth={1.6}
                />
              </View>
            }
            title="No saved addresses yet"
            message="Add your first delivery address so we know where to bring the smoky goodness."
            actionLabel="Add an address"
            onAction={addNew}
          />
        </View>
      );
    }
    return (
      <View>
        <Text variant="caption" tone="label" className="mb-3 ml-0.5">
          Saved addresses
        </Text>
        <View className="gap-3">
          {list.map(address => (
            <AddressCard
              key={address.id}
              address={address}
              ownPhone={ownPhone}
              isChosen={address.id === chosenId}
              isUndeliverableDefault={
                address.isDefault && deliveryStatusOf(address) !== 'deliverable'
              }
              onPress={() => handleCardPress(address)}
              onEdit={() =>
                navigation.navigate('AddressForm', { addressId: address.id })
              }
              onDelete={() => setPendingDelete(address)}
              onPin={() =>
                navigation.navigate('AddressForm', { addressId: address.id })
              }
            />
          ))}
        </View>
      </View>
    );
  })();

  return (
    <View className="flex-1 bg-canvas">
      <View className="border-b border-card-hairline bg-surface">
        {/* Layout-only: the status-bar inset is a runtime value. */}
        <View style={{ height: insets.top }} />
        <View className="px-4.5 pt-2 pb-3.5 gap-3.5">
          <View className="flex-row items-center gap-3">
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
            <Text variant="item" weight="800" accessibilityRole="header">
              {from === 'profile'
                ? 'Saved addresses'
                : 'Select delivery address'}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() =>
              navigation.navigate('LocationSearch', { returnTo: 'list' })
            }
            activeOpacity={0.85}
            accessibilityRole="search"
            accessibilityLabel="Search for area, street name"
            className="flex-row items-center gap-2.5 rounded-md bg-sunken px-3.5 py-3"
          >
            <Icon
              icon={Search}
              className="text-muted"
              size={18}
              strokeWidth={2}
            />
            <Text variant="fine" tone="muted" weight="600">
              Search for area, street name…
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View className="gap-2.5 mb-4.5">
          <AddressActionRow
            variant="location"
            onPress={location.start}
            isBusy={location.isLocating}
          />
          <AddressActionRow variant="add" onPress={addNew} />
        </View>
        {content}
      </ScrollView>

      {toast ? (
        <View
          pointerEvents="none"
          // Layout-only: floats just above the bar, whose height is measured.
          style={{
            bottom: (hasAddresses ? barHeight : insets.bottom) + TOAST_GAP,
          }}
          className="absolute left-md right-md"
        >
          <Toast message={toast} accent="ember" />
        </View>
      ) : null}

      {hasAddresses ? (
        <StickyActionBar
          label={
            chosen
              ? `Deliver to ${addressTitle(chosen)}`
              : 'Choose an address we deliver to'
          }
          icon={MapPin}
          isDisabled={!chosen}
          bottomInset={insets.bottom}
          onPress={handleDeliver}
          onLayout={e => setBarHeight(e.nativeEvent.layout.height)}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          icon={Trash2}
          title="Delete this address?"
          message={`“${addressTitle(pendingDelete)}” will be removed permanently. This can't be undone.`}
          cancelLabel="Keep it"
          confirmLabel="Delete"
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}

      {location.sheet ? <LocationPermissionSheet {...location.sheet} /> : null}
    </View>
  );
};

/** Layout-only: room under the last card so it clears the sticky bar. */
const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 },
});
