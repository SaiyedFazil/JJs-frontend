import { useCallback, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AREA_DELTA, FALLBACK_CENTER, STREET_DELTA } from '@/constants/map';
import { useAppToast } from '@/hooks/use-app-toast';
import { useCurrentAddress } from '@/hooks/use-current-address';
import {
  addressFormReducer,
  areaCard,
  canSave,
  initialFormState,
  type AddressFormState,
  type Owner,
} from '@/lib/address-form-state';
import type { Coordinates, PlaceSuggestion } from '@/types/address.types';
import type { MainStackParamList } from '@/types/navigation.types';
import { usePinLookup } from './use-pin-lookup';
import { pickFailure, usePlaceSearch } from './use-place-search';

type Navigation = NativeStackNavigationProp<
  MainStackParamList,
  'LocationPicker'
>;

/** A pin at rest, with its lookup answered. */
const canConfirm = (state: AddressFormState): boolean =>
  canSave(state) && state.lookup.status === 'done';

/** The picker never saves, so it needs no one's name or number. */
const NO_OWNER: Owner = { name: '', phone: '', phoneUsable: true };

/**
 * The first step of adding an address: choose the spot on a full map, by
 * moving it, Locate me, or a search, then confirm it. The pin and its lookups
 * run through the same reducer and machinery as the form, so the form opens
 * on exactly what the customer confirmed here.
 */
export const useLocationPicker = (
  params: MainStackParamList['LocationPicker'],
) => {
  const navigation = useNavigation<Navigation>();
  const toast = useAppToast();

  const [state, dispatch] = useReducer(addressFormReducer, undefined, () =>
    initialFormState({ owner: NO_OWNER }),
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  // The map's opening view, fixed for the life of the screen: the spot handed
  // over; else near the customer, at their current address, while GPS finds
  // them; else the area around the kitchen, zoomed out so no one place looks
  // chosen.
  const { current: currentAddress } = useCurrentAddress();
  const initialView = useMemo<{ center: Coordinates; delta: number }>(() => {
    const start = params?.start;
    if (start?.kind === 'fix' || start?.kind === 'pin') {
      return { center: start.at, delta: STREET_DELTA };
    }
    if (
      currentAddress.kind === 'address' &&
      currentAddress.address.coordinates
    ) {
      return {
        center: currentAddress.address.coordinates,
        delta: STREET_DELTA,
      };
    }
    return { center: FALLBACK_CENTER, delta: AREA_DELTA };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pin = usePinLookup({
    stateRef,
    dispatch,
    initialCenter: initialView.center,
    opensZoomedOut: initialView.delta !== STREET_DELTA,
    start: params?.start,
  });

  // ── Search ─────────────────────────────────────────────────────────────────
  const search = usePlaceSearch();
  const [pickingId, setPickingId] = useState<string | null>(null);

  /** Opens a search result on the map; false when it couldn't be opened. */
  const pickSuggestion = useCallback(
    async (suggestion: PlaceSuggestion): Promise<boolean> => {
      if (pickingId) return false;
      setPickingId(suggestion.placeId);
      try {
        const picked = await search.pick(suggestion);
        pin.applyPicked(picked);
        search.setQuery('');
        return true;
      } catch (error) {
        const { title, message } = pickFailure(error);
        toast.error(title, message);
        return false;
      } finally {
        setPickingId(null);
      }
    },
    [pickingId, pin, search, toast],
  );

  // ── Confirm ────────────────────────────────────────────────────────────────
  /**
   * The form has no map of its own, so it needs the spot's lookup: Confirm
   * waits for one (a failed lookup offers Retry). It opens the form there,
   * or, from the form's Change, takes the spot back to that form — merged, so
   * an edit keeps its addressId and nothing typed is lost.
   */
  const returnsToForm = params?.returnTo === 'form';
  const confirm = useCallback(() => {
    const current = stateRef.current;
    if (!canConfirm(current) || current.lookup.status !== 'done') return;
    const picked = {
      lookup: current.lookup.lookup,
      name: current.placeName ?? '',
      source: current.locationSource,
    };
    if (returnsToForm) {
      navigation.popTo('AddressForm', { picked }, { merge: true });
    } else {
      navigation.navigate('AddressForm', { picked });
    }
  }, [navigation, returnsToForm]);

  // ── What the screen shows ──────────────────────────────────────────────────
  const lookup = state.lookup;
  const found = lookup.status === 'done' ? lookup.lookup : null;

  return {
    initialView,
    /** The opening GPS fix is on its way: the map shows "Locating you…". */
    isFindingYou: state.awaitingFix,
    stopLocating: pin.stopLocating,
    mapRef: pin.mapRef,
    onMapSettled: pin.onMapSettled,
    onDragStart: pin.onDragStart,
    retryLookup: pin.retryLookup,
    locateFlow: pin.locateFlow,
    card: areaCard(state),
    /** The full address under the card's title. */
    formattedAddress:
      found?.address?.formattedAddress ?? state.formattedAddress ?? null,
    outOfZoneKm: found && !found.isServiceable ? found.distanceKm : null,
    approximate: state.approximate,
    search,
    pickingId,
    pickSuggestion,
    canConfirm: canConfirm(state),
    confirm,
  };
};
