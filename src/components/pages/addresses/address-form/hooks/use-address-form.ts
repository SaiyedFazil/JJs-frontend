import {
  createRef,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { TextInput } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  FALLBACK_CENTER,
  LOOKUP_MIN_MOVE_M,
  LOOKUP_SETTLE_MS,
} from '@/constants/map';
import { useAddressMutations } from '@/hooks/use-addresses';
import { useAppToast } from '@/hooks/use-app-toast';
import { useDeviceLocation } from '@/hooks/use-device-location';
import { useGoBackWithToast } from '@/hooks/use-route-toast';
import { addressFieldErrors } from '@/lib/api/address/address-api';
import { errorMessage } from '@/lib/api/api-error';
import { locationApi } from '@/lib/api/location/location-api';
import {
  buildAddressPatch,
  isUsableOwnPhone,
  toNewAddress,
} from '@/lib/address-format';
import {
  FIELD_ORDER,
  addressFormReducer,
  areaCard,
  canSave,
  firstErrorField,
  initialFormState,
  needsLookupAt,
  toAddressFields,
  visibleFields,
  type Owner,
} from '@/lib/address-form-state';
import { cleanText, validateAddressForm } from '@/lib/address-validation';
import { metersBetween } from '@/lib/geo';
import { useAuthStore } from '@/store/auth.store';
import type {
  Address,
  AddressLabel,
  Coordinates,
  FieldErrors,
  FormFieldKey,
  LocationSource,
} from '@/types/address.types';
import type { MainStackParamList } from '@/types/navigation.types';
import { useLocationFlow } from '../../hooks/use-location-flow';
import type { PinMapHandle } from '../components/PinMap';

type Navigation = NativeStackNavigationProp<MainStackParamList, 'AddressForm'>;

/**
 * The address form's behaviour (spec section 2): where the map opens, when
 * the pinned spot is looked up, applying a search pick, Locate me, and
 * saving. Every decision about values and errors is in the pure
 * address-form-state reducer; this hook owns the map, timers and requests.
 */
export const useAddressForm = ({
  params,
  address,
}: {
  params: MainStackParamList['AddressForm'];
  /** The address being edited, or undefined to add one. */
  address: Address | undefined;
}) => {
  const navigation = useNavigation<Navigation>();
  const device = useDeviceLocation();
  const toast = useAppToast();
  const goBackWithToast = useGoBackWithToast();
  const { create, update } = useAddressMutations();

  const user = useAuthStore(s => s.user);
  const owner = useMemo<Owner>(
    () => ({
      name: cleanText(`${user?.firstName ?? ''} ${user?.lastName ?? ''}`),
      phone: user?.phoneNumber ?? '',
      phoneUsable: isUsableOwnPhone(
        user?.countryCode ?? '',
        user?.phoneNumber ?? '',
      ),
    }),
    [user],
  );

  const [state, dispatch] = useReducer(addressFormReducer, undefined, () =>
    initialFormState({ address, owner }),
  );
  const [isSaving, setSaving] = useState(false);

  // Read inside async callbacks, which would otherwise see a stale render.
  const stateRef = useRef(state);
  stateRef.current = state;

  const initialCenter = useMemo<Coordinates>(() => {
    if (params?.picked) return params.picked.lookup.coordinates;
    if (address?.coordinates) return address.coordinates;
    if (params?.start?.kind === 'fix') return params.start.at;
    return FALLBACK_CENTER;
    // The map's opening view: fixed for the life of the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mapRef = useRef<PinMapHandle>(null);
  const fieldRefs = useMemo(
    () =>
      Object.fromEntries(
        FIELD_ORDER.map(field => [field, createRef<TextInput>()]),
      ) as Record<FormFieldKey, RefObject<TextInput | null>>,
    [],
  );

  // ── Lookups ────────────────────────────────────────────────────────────────
  const controller = useRef<AbortController | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The app's own last move: its settle is not a customer drag. */
  const expectedSettle = useRef<Coordinates | null>(null);
  /** The customer has placed the pin themselves: a late GPS fix must not move it. */
  const pinTaken = useRef(false);

  const runLookup = useCallback((at: Coordinates) => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    dispatch({ type: 'lookupStarted', at });
    locationApi.reverseGeocode(at, request.signal).then(
      lookup => {
        if (!request.signal.aborted)
          dispatch({ type: 'lookupSucceeded', lookup });
      },
      error => {
        if (!request.signal.aborted) {
          dispatch({
            type: 'lookupFailed',
            at,
            message: errorMessage(error, "Couldn't look up the address"),
          });
        }
      },
    );
  }, []);

  /**
   * Sends the settled spot's request once the map has been still for a
   * moment — if the reducer is still waiting on that spot (it put the lookup
   * on hold there when the map settled), so the two never disagree.
   */
  const scheduleLookup = useCallback(
    (at: Coordinates) => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => {
        const { lookup } = stateRef.current;
        if (lookup.status === 'loading' && metersBetween(lookup.at, at) < 1) {
          runLookup(at);
        }
      }, LOOKUP_SETTLE_MS);
    },
    [runLookup],
  );

  /** Moves the map, unless it is already there (its settle wouldn't come). */
  const moveTo = useCallback(
    (at: Coordinates) => {
      const current = stateRef.current.pin ?? initialCenter;
      if (metersBetween(current, at) < LOOKUP_MIN_MOVE_M) return;
      expectedSettle.current = at;
      mapRef.current?.moveTo(at);
    },
    [initialCenter],
  );

  /** The app places the pin at a real position (a GPS fix) and looks it up. */
  const place = useCallback(
    (at: Coordinates, source: LocationSource, approximate = false) => {
      // A drag's lookup still waiting to be sent would otherwise land last.
      if (settleTimer.current) clearTimeout(settleTimer.current);
      moveTo(at);
      dispatch({ type: 'pinPlaced', at, source, approximate });
      runLookup(at);
    },
    [moveTo, runLookup],
  );

  // Where the map opens.
  // - An edit with a pin: nothing — no automatic lookup, so the saved
  //   building and area aren't replaced.
  // - "Enter address manually": the fallback centre, as a view only. There is
  //   no pin until the customer moves the map, taps Locate me, or searches.
  // - Otherwise a silent GPS fix. An add pins it (it's where they are); an old
  //   address with no pin only moves the view there, since the customer may
  //   be somewhere else — they settle the pin themselves before saving.
  useEffect(() => {
    if (params?.picked || address?.coordinates) return;
    const start = params?.start ?? { kind: 'device' };
    if (start.kind === 'fix') {
      place(start.at, 'gps', start.approximate);
      return;
    }
    if (start.kind === 'fallback') return;

    const pinsTheFix = !address;
    let cancelled = false;
    dispatch({ type: 'locatingStarted' });
    const settle = (fix: { at: Coordinates; approximate: boolean } | null) => {
      if (cancelled) return;
      if (fix && !pinTaken.current) {
        if (pinsTheFix) {
          place(fix.at, 'gps', fix.approximate);
          return;
        }
        moveTo(fix.at);
      }
      dispatch({ type: 'locatingEnded' });
    };
    device.locate().then(
      outcome => settle(outcome.kind === 'fix' ? outcome.fix : null),
      () => settle(null),
    );
    return () => {
      cancelled = true;
    };
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A search pick: on open, or back from Change. Applied once, then cleared.
  const picked = params?.picked;
  useEffect(() => {
    if (!picked) return;
    pinTaken.current = true;
    controller.current?.abort();
    if (settleTimer.current) clearTimeout(settleTimer.current);
    moveTo(picked.lookup.coordinates);
    dispatch({ type: 'placePicked', place: picked });
    navigation.setParams({ picked: undefined });
  }, [moveTo, navigation, picked]);

  useEffect(
    () => () => {
      controller.current?.abort();
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    [],
  );

  /** A drag began: Save waits, and a late GPS fix must not move the map. */
  const onDragStart = useCallback(() => {
    pinTaken.current = true;
    if (!stateRef.current.dragging) dispatch({ type: 'dragStarted' });
  }, []);

  const onMapSettled = useCallback(
    (center: Coordinates, isGesture: boolean) => {
      const endDrag = () => {
        if (stateRef.current.dragging) dispatch({ type: 'dragEnded' });
      };
      const expected = expectedSettle.current;
      if (expected && metersBetween(center, expected) < LOOKUP_MIN_MOVE_M) {
        expectedSettle.current = null;
        endDrag();
        return;
      }
      if (!isGesture) {
        endDrag();
        return;
      }
      pinTaken.current = true;
      if (needsLookupAt(stateRef.current, center)) {
        // The old spot's request is stale the moment the map settles here.
        controller.current?.abort();
        scheduleLookup(center);
      }
      dispatch({ type: 'mapMoved', at: center });
    },
    [scheduleLookup],
  );

  const retryLookup = useCallback(() => {
    const pin = stateRef.current.pin;
    if (pin) runLookup(pin);
  }, [runLookup]);

  const locateFlow = useLocationFlow({
    onFix: fix => {
      pinTaken.current = true;
      place(fix.at, 'gps', fix.approximate);
    },
    onManual: () => {},
  });

  // ── Fields ─────────────────────────────────────────────────────────────────
  const setField = useCallback(
    (field: FormFieldKey, value: string) =>
      dispatch({ type: 'edit', field, value }),
    [],
  );
  const blurField = useCallback(
    (field: FormFieldKey) => dispatch({ type: 'blur', field }),
    [],
  );
  const setLabel = useCallback(
    (label: AddressLabel) => dispatch({ type: 'setLabel', label }),
    [],
  );
  const toggleContact = useCallback(
    () => dispatch({ type: 'toggleContact' }),
    [],
  );

  const focusFirst = useCallback(
    (errors: FieldErrors) => {
      const field = firstErrorField(errors);
      // The form's KeyboardAwareScrollView brings a focused input into view.
      if (field) fieldRefs[field].current?.focus();
    },
    [fieldRefs],
  );

  // ── Save ───────────────────────────────────────────────────────────────────
  const save = useCallback(async () => {
    const current = stateRef.current;
    if (isSaving || !canSave(current)) return;

    const errors = validateAddressForm(current.values, {
      show: visibleFields(current),
      saved: current.saved,
    });
    if (Object.keys(errors).length > 0) {
      dispatch({ type: 'validate' });
      focusFirst(errors);
      return;
    }
    const fields = toAddressFields(current, owner);
    if (!fields) return;

    setSaving(true);
    try {
      if (address) {
        await update.mutateAsync({
          id: address.id,
          patch: buildAddressPatch(address, fields),
        });
        goBackWithToast('Address updated');
      } else {
        const deliverable =
          current.lookup.status === 'done' &&
          current.lookup.lookup.isServiceable;
        await create.mutateAsync(toNewAddress(fields, deliverable));
        goBackWithToast('Address saved');
      }
    } catch (error) {
      const fieldErrors = addressFieldErrors(error);
      if (Object.keys(fieldErrors).length > 0) {
        dispatch({ type: 'serverErrors', errors: fieldErrors });
        focusFirst(fieldErrors);
      } else {
        toast.error(
          "Couldn't save the address",
          errorMessage(error, 'Please try again.'),
        );
      }
    } finally {
      setSaving(false);
    }
  }, [
    address,
    create,
    focusFirst,
    goBackWithToast,
    isSaving,
    owner,
    toast,
    update,
  ]);

  // ── What the screen shows ──────────────────────────────────────────────────
  const lookup = state.lookup;
  const outOfZoneKm =
    lookup.status === 'done'
      ? lookup.lookup.isServiceable
        ? null
        : lookup.lookup.distanceKm
      : lookup.status === 'idle' && address && !address.isServiceable
        ? address.distanceKm
        : null;

  return {
    mode: state.mode,
    state,
    show: visibleFields(state),
    card: areaCard(state),
    outOfZoneKm,
    initialCenter,
    mapRef,
    fieldRefs,
    setField,
    blurField,
    setLabel,
    toggleContact,
    onMapSettled,
    onDragStart,
    retryLookup,
    locateFlow,
    save,
    isSaving,
    canSave: canSave(state) && !isSaving,
  };
};
