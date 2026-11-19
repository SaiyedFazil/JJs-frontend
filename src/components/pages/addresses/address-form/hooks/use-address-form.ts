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
import type { TextInputInstance } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAddressMutations } from '@/hooks/use-addresses';
import { useAppToast } from '@/hooks/use-app-toast';
import { useGoBackWithToast } from '@/hooks/use-route-toast';
import { addressFieldErrors } from '@/lib/api/address/address-api';
import { errorMessage } from '@/lib/api/api-error';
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
  isAreaLocked,
  toAddressFields,
  visibleFields,
  type Owner,
} from '@/lib/address-form-state';
import { cleanText, validateAddressForm } from '@/lib/address-validation';
import { useAuthStore } from '@/store/auth.store';
import type {
  Address,
  AddressLabel,
  FieldErrors,
  FormFieldKey,
} from '@/types/address.types';
import type { MainStackParamList } from '@/types/navigation.types';

type Navigation = NativeStackNavigationProp<MainStackParamList, 'AddressForm'>;

/**
 * The address form's behaviour (spec section 2): the spot confirmed on the
 * map picker, Change, the fields and saving. Every decision about values and
 * errors is in the pure address-form-state reducer; this hook owns the
 * navigation and the requests.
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

  const [state, dispatch] = useReducer(addressFormReducer, undefined, () => {
    const opening = initialFormState({ address, owner });
    // An add opens on the spot confirmed on the map picker.
    return params?.picked
      ? addressFormReducer(opening, {
          type: 'placePicked',
          place: params.picked,
        })
      : opening;
  });
  const [isSaving, setSaving] = useState(false);

  // Read inside async callbacks, which would otherwise see a stale render.
  const stateRef = useRef(state);
  stateRef.current = state;

  const fieldRefs = useMemo(
    () =>
      Object.fromEntries(
        FIELD_ORDER.map(field => [field, createRef<TextInputInstance>()]),
      ) as Record<FormFieldKey, RefObject<TextInputInstance | null>>,
    [],
  );

  // ── The location ───────────────────────────────────────────────────────────
  // A new spot from Change arrives as `picked`: applied once, then cleared.
  // The one the form opened on is already in its first state.
  const picked = params?.picked;
  const openedOn = useRef(params?.picked);
  useEffect(() => {
    if (!picked) return;
    if (picked !== openedOn.current) {
      dispatch({ type: 'placePicked', place: picked });
    }
    openedOn.current = undefined;
    navigation.setParams({ picked: undefined });
  }, [navigation, picked]);

  /**
   * Change: the map picker, over the form, on the current spot. Its Confirm
   * brings the new spot back here, so nothing typed is lost.
   */
  const changeLocation = useCallback(() => {
    const { pin, locationSource } = stateRef.current;
    navigation.push('LocationPicker', {
      start: pin
        ? { kind: 'pin', at: pin, source: locationSource }
        : { kind: 'device' },
      returnTo: 'form',
    });
  }, [navigation]);

  /** An add began on the map picker, which is still beneath the form. */
  const pickerIsBeneath = useCallback(() => {
    const nav = navigation.getState();
    return nav.routes[nav.index - 1]?.name === 'LocationPicker';
  }, [navigation]);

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
        // Past the picker too, to the screen the add began on.
        goBackWithToast('Address saved', pickerIsBeneath() ? 2 : 1);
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
    pickerIsBeneath,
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
    /** The full address under the location card's title. */
    formattedAddress: state.formattedAddress,
    outOfZoneKm,
    /** The area is the map's: shown, but not typed in. */
    areaLocked: isAreaLocked(state),
    fieldRefs,
    setField,
    blurField,
    setLabel,
    toggleContact,
    /** Sent as the contact while contact details are off. */
    owner,
    changeLocation,
    save,
    isSaving,
    canSave: canSave(state) && !isSaving,
  };
};
