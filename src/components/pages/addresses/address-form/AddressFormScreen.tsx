import React, { useCallback, useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { MapPin } from 'lucide-react-native';
import {
  EmptyState,
  FormScreen,
  Icon,
  SkeletonCard,
  Text,
  TextField,
  type TextFieldProps,
} from '@/components/ui';
import {
  PHONE_DIGITS,
  PIN_CODE_DIGITS,
  TEXT_LIMITS,
  type TextLimitKey,
} from '@/constants/address-fields';
import { useAddresses } from '@/hooks/use-addresses';
import { inputLimit } from '@/lib/address-validation';
import type { Address, FormFieldKey } from '@/types/address.types';
import type { MainStackParamList } from '@/types/navigation.types';
import { LocationPermissionSheet } from '../components/LocationPermissionSheet';
import { StickyActionBar } from '../components/StickyActionBar';
import { AreaCard } from './components/AreaCard';
import { ContactToggle } from './components/ContactToggle';
import { PinMap } from './components/PinMap';
import { SaveAsPicker } from './components/SaveAsPicker';
import { useAddressForm } from './hooks/use-address-form';

type Navigation = NativeStackNavigationProp<MainStackParamList, 'AddressForm'>;
type Params = MainStackParamList['AddressForm'];

/** One field's fixed presentation: its label, hint and keyboard. */
const FIELDS: Record<
  FormFieldKey,
  { label: string; placeholder: string } & Pick<
    TextFieldProps,
    'keyboardType' | 'autoCapitalize' | 'autoCorrect'
  >
> = {
  flat: {
    label: 'Flat / house no.',
    placeholder: '351',
    autoCapitalize: 'characters',
    autoCorrect: false,
  },
  floor: { label: 'Floor (opt.)', placeholder: '4th', autoCorrect: false },
  building: {
    label: 'Building / apartment',
    placeholder: 'Maison Residency',
    autoCapitalize: 'words',
  },
  area: {
    label: 'Area / street',
    placeholder: 'Auto-filled from map',
    autoCapitalize: 'words',
  },
  landmark: {
    label: 'Landmark (opt.)',
    placeholder: 'Near Maison Metro',
    autoCapitalize: 'words',
  },
  city: { label: 'City', placeholder: 'Ahmedabad', autoCapitalize: 'words' },
  state: { label: 'State', placeholder: 'Gujarat', autoCapitalize: 'words' },
  pinCode: {
    label: 'PIN code',
    placeholder: '380009',
    keyboardType: 'number-pad',
    autoCorrect: false,
  },
  customLabel: {
    label: 'Custom name',
    placeholder: "e.g. Mom's Place",
    autoCapitalize: 'words',
  },
  receiverName: {
    label: "Receiver's name",
    placeholder: "Receiver's name",
    autoCapitalize: 'words',
  },
  receiverPhone: {
    label: 'Phone',
    placeholder: 'Phone',
    keyboardType: 'number-pad',
    autoCorrect: false,
  },
};

const maxLengthOf = (field: FormFieldKey, saved?: string) => {
  if (field === 'pinCode') return PIN_CODE_DIGITS;
  if (field === 'receiverPhone') return PHONE_DIGITS;
  return inputLimit(field as TextLimitKey, saved);
};

/**
 * Add or edit an address (spec section 2; design: Addresses.dc.html, the
 * add/edit screen): the map with its fixed pin across the top, and the form
 * in a sheet below it, with Save riding above the keyboard.
 */
const AddressForm = ({
  params,
  address,
}: {
  params: Params;
  address: Address | undefined;
}) => {
  const navigation = useNavigation<Navigation>();
  const insets = useSafeAreaInsets();
  const form = useAddressForm({ params, address });
  const { state } = form;
  const [barHeight, setBarHeight] = useState(0);

  const field = (key: FormFieldKey, className = '') => (
    <TextField
      ref={form.fieldRefs[key]}
      label={FIELDS[key].label}
      placeholder={FIELDS[key].placeholder}
      keyboardType={FIELDS[key].keyboardType}
      autoCapitalize={FIELDS[key].autoCapitalize ?? 'sentences'}
      autoCorrect={FIELDS[key].autoCorrect}
      maxLength={maxLengthOf(key, state.saved[key])}
      returnKeyType="next"
      value={state.values[key]}
      onChangeText={value => form.setField(key, value)}
      onBlur={() => form.blurField(key)}
      error={state.errors[key]}
      className={className}
    />
  );

  return (
    <View className="flex-1 bg-canvas">
      <PinMap
        ref={form.mapRef}
        initialCenter={form.initialCenter}
        onSettled={form.onMapSettled}
        onLocateMe={form.locateFlow.start}
        onBack={navigation.goBack}
      />

      <FormScreen
        className="-mt-4 rounded-t-sheet bg-canvas"
        bottomOffset={barHeight + 24}
        contentContainerStyle={styles.content}
      >
        <View className="mb-4 h-1.25 w-10 self-center rounded-sm bg-border-strong" />
        <Text variant="h2" weight="700" accessibilityRole="header">
          {form.mode === 'edit' ? 'Edit address' : 'Add address details'}
        </Text>

        <AreaCard
          card={form.card}
          outOfZoneKm={form.outOfZoneKm}
          approximate={state.approximate}
          onChange={() =>
            navigation.navigate('LocationSearch', { returnTo: 'form' })
          }
          onRetry={form.retryLookup}
        />

        <View className="flex-row gap-2.5">
          {field('flat', 'flex-1')}
          {field('floor', 'flex-1')}
        </View>
        {field('building')}
        {field('area')}
        {field('landmark')}
        {form.show.city ? field('city') : null}
        {form.show.state ? field('state') : null}
        {form.show.pinCode ? field('pinCode') : null}

        <SaveAsPicker value={state.values.label} onChange={form.setLabel} />
        {state.values.label === 'other' ? (
          <View className="mt-3.5">
            {field('customLabel', 'mb-1')}
            <Text
              variant="micro"
              tone="label"
              weight="600"
              className="self-end mb-sm"
            >
              {`${state.values.customLabel.length}/${TEXT_LIMITS.customLabel.max}`}
            </Text>
          </View>
        ) : null}

        <View className="mt-3.5">
          <ContactToggle
            isOn={state.values.contactOn}
            onToggle={form.toggleContact}
          />
        </View>
        {state.values.contactOn ? (
          <View className="mt-3.5 flex-row gap-2.5">
            <View className="flex-[1.2]">{field('receiverName')}</View>
            <View className="flex-1">
              <TextField
                ref={form.fieldRefs.receiverPhone}
                label={FIELDS.receiverPhone.label}
                placeholder={FIELDS.receiverPhone.placeholder}
                prefix="+91"
                keyboardType="number-pad"
                autoCorrect={false}
                maxLength={PHONE_DIGITS}
                value={state.values.receiverPhone}
                onChangeText={value => form.setField('receiverPhone', value)}
                onBlur={() => form.blurField('receiverPhone')}
                error={state.errors.receiverPhone}
              />
            </View>
          </View>
        ) : null}
      </FormScreen>

      <KeyboardStickyView>
        <StickyActionBar
          label={form.mode === 'edit' ? 'Update address' : 'Save address'}
          isDisabled={!form.canSave && !form.isSaving}
          isLoading={form.isSaving}
          bottomInset={insets.bottom}
          onPress={form.save}
          onLayout={e => setBarHeight(e.nativeEvent.layout.height)}
        />
      </KeyboardStickyView>

      {form.locateFlow.sheet ? (
        <LocationPermissionSheet {...form.locateFlow.sheet} />
      ) : null}
    </View>
  );
};

export const AddressFormScreen = () => {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<RouteProp<MainStackParamList, 'AddressForm'>>();
  const params = route.params;
  const { data: list } = useAddresses();

  // A light map under a translucent status bar: dark glyphs.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('dark-content');
    }, []),
  );

  const addressId = params?.addressId;
  const address =
    addressId === undefined ? undefined : list?.find(a => a.id === addressId);

  if (addressId !== undefined && !address) {
    return (
      <View className="flex-1 bg-canvas justify-center">
        {list ? (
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
            title="This address no longer exists"
            message="It may have been deleted on another device."
            actionLabel="Go back"
            onAction={navigation.goBack}
          />
        ) : (
          <SkeletonCard count={2} />
        )}
      </View>
    );
  }

  // Keyed by the address, so moving between addresses starts a fresh form.
  return (
    <AddressForm key={addressId ?? 'new'} params={params} address={address} />
  );
};

/** Layout-only: the sheet's padding, and room under the last field. */
const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 32 },
});
