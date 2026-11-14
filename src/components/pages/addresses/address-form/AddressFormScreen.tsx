import React, { useCallback, useState } from 'react';
import { StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { ChevronLeft, MapPin } from 'lucide-react-native';
import {
  EmptyState,
  FloatingLabelField,
  FormScreen,
  Icon,
  SkeletonCard,
  Text,
  type FloatingLabelFieldProps,
} from '@/components/ui';
import { TEXT_LIMITS } from '@/constants/address-fields';
import { useAddresses } from '@/hooks/use-addresses';
import { inputMaxLength } from '@/lib/address-validation';
import type { Address, FormFieldKey } from '@/types/address.types';
import type { MainStackParamList } from '@/types/navigation.types';
import { StickyActionBar } from '../components/StickyActionBar';
import { AreaCard } from './components/AreaCard';
import { ContactToggle } from './components/ContactToggle';
import { SaveAsPicker } from './components/SaveAsPicker';
import { useAddressForm } from './hooks/use-address-form';

type Navigation = NativeStackNavigationProp<MainStackParamList, 'AddressForm'>;
type Params = MainStackParamList['AddressForm'];

/** One field's fixed presentation: its label and keyboard. */
const FIELDS: Record<
  FormFieldKey,
  { label: string } & Pick<
    FloatingLabelFieldProps,
    'keyboardType' | 'autoCapitalize' | 'autoCorrect'
  >
> = {
  flat: {
    label: 'Flat / house no.',
    autoCapitalize: 'characters',
    autoCorrect: false,
  },
  floor: { label: 'Floor (optional)', autoCorrect: false },
  building: { label: 'Building / Locality', autoCapitalize: 'words' },
  area: { label: 'Area / street', autoCapitalize: 'words' },
  landmark: { label: 'Landmark (optional)', autoCapitalize: 'words' },
  city: { label: 'City', autoCapitalize: 'words' },
  state: { label: 'State', autoCapitalize: 'words' },
  pinCode: {
    label: 'PIN code',
    keyboardType: 'number-pad',
    autoCorrect: false,
  },
  customLabel: { label: 'Custom name', autoCapitalize: 'words' },
  receiverName: { label: "Receiver's name", autoCapitalize: 'words' },
  receiverPhone: {
    label: "Receiver's phone",
    keyboardType: 'number-pad',
    autoCorrect: false,
  },
};

/**
 * The custom name becomes the address's title, so its input stops at the
 * limit and says so then, rather than counting every letter.
 */
const limitReached = (key: FormFieldKey, value: string): string | undefined =>
  key === 'customLabel' && value.length >= TEXT_LIMITS.customLabel.max
    ? `Custom name can be up to ${TEXT_LIMITS.customLabel.max} characters`
    : undefined;

/**
 * Add or edit an address (spec section 2): the location confirmed on the map
 * picker at the top, with Change, then the details, with Save riding above
 * the keyboard. The area is the map's and can't be typed over.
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
    <FloatingLabelField
      ref={form.fieldRefs[key]}
      label={FIELDS[key].label}
      keyboardType={FIELDS[key].keyboardType}
      autoCapitalize={FIELDS[key].autoCapitalize ?? 'sentences'}
      autoCorrect={FIELDS[key].autoCorrect}
      maxLength={inputMaxLength(key, state.saved[key])}
      returnKeyType="next"
      value={state.values[key]}
      onChangeText={value => form.setField(key, value)}
      onBlur={() => form.blurField(key)}
      error={state.errors[key] ?? limitReached(key, state.values[key])}
      readOnlyHint={
        key === 'area' && form.areaLocked
          ? 'Set from the map. Use Change to move the pin.'
          : undefined
      }
      className={className}
    />
  );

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
          <Text variant="item" weight="800" accessibilityRole="header">
            {form.mode === 'edit' ? 'Edit address' : 'Add address details'}
          </Text>
        </View>
      </View>

      <FormScreen
        bottomOffset={barHeight + 24}
        contentContainerStyle={styles.content}
      >
        <AreaCard
          card={form.card}
          formattedAddress={form.formattedAddress}
          outOfZoneKm={form.outOfZoneKm}
          onChange={form.changeLocation}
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
          <View className="mt-3.5">{field('customLabel')}</View>
        ) : null}

        <View className="mt-3.5">
          <ContactToggle
            isOn={state.values.contactOn}
            onToggle={form.toggleContact}
            ownName={form.owner.name}
            ownPhone={form.owner.phone}
          />
        </View>
        {state.values.contactOn ? (
          <View className="mt-3.5">
            {field('receiverName')}
            <FloatingLabelField
              ref={form.fieldRefs.receiverPhone}
              label={FIELDS.receiverPhone.label}
              prefix="+91"
              keyboardType="number-pad"
              autoCorrect={false}
              maxLength={inputMaxLength('receiverPhone')}
              value={state.values.receiverPhone}
              onChangeText={value => form.setField('receiverPhone', value)}
              onBlur={() => form.blurField('receiverPhone')}
              error={state.errors.receiverPhone}
            />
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
    </View>
  );
};

export const AddressFormScreen = () => {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<RouteProp<MainStackParamList, 'AddressForm'>>();
  const params = route.params;
  const { data: list } = useAddresses();

  // A light header under a translucent status bar: dark glyphs.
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

/** Layout-only: the form's padding, and room under the last field. */
const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 32 },
});
