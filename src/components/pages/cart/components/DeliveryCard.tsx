import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Skeleton } from 'heroui-native';
import { Bike, MapPin } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';
import {
  addressLine,
  addressTitle,
  formatDistance,
} from '@/lib/address-format';
import type { CurrentAddress } from '@/types/address.types';

const CardButton = ({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.8}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    className="rounded-sm border-2 border-border-strong bg-surface px-3 py-2"
  >
    <Text variant="micro" tone="ember" weight="800">
      {label}
    </Text>
  </TouchableOpacity>
);

/**
 * Where the order is going, at the top of the cart (spec section 5): the
 * current saved address with Change, over a strip with the ETA and distance.
 * An address we can't deliver to says so; with none, it offers Add.
 */
export const DeliveryCard = ({
  current,
  etaMinutes,
  onChange,
  onPin,
  onAdd,
  onRetry,
}: {
  current: CurrentAddress;
  etaMinutes: number;
  onChange: () => void;
  onPin: (addressId: number) => void;
  onAdd: () => void;
  onRetry: () => void;
}) => {
  let title: React.ReactNode;
  let detail: string | null = null;
  let button: React.ReactNode = null;
  let strip: React.ReactNode = null;

  switch (current.kind) {
    case 'loading':
      title = <Skeleton className="mt-1 h-4 w-2/3 rounded-sm" />;
      break;
    case 'unavailable':
      title = (
        <Text variant="body" weight="800">
          Couldn't load your address
        </Text>
      );
      detail = 'Check your connection and try again.';
      button = (
        <CardButton
          label="Retry"
          accessibilityLabel="Retry loading your address"
          onPress={onRetry}
        />
      );
      break;
    case 'none':
      title = (
        <Text variant="body" weight="800">
          Add a delivery address
        </Text>
      );
      detail = "We'll check that we deliver there";
      button = (
        <CardButton
          label="Add"
          accessibilityLabel="Add a delivery address"
          onPress={onAdd}
        />
      );
      break;
    case 'address': {
      const name = addressTitle(current.address);
      const km = current.address.distanceKm;
      detail = addressLine(current.address);
      if (current.delivery === 'deliverable') {
        title = (
          <Text variant="body" weight="800">
            {`Delivering to ${name}`}
          </Text>
        );
        strip = (
          <View className="flex-row items-center gap-2 border-t border-row-divider px-4 py-2.5">
            <Icon
              icon={Bike}
              className="text-ember"
              size={16}
              strokeWidth={2}
            />
            <Text variant="fine" weight="700">
              {`Arrives in ~${etaMinutes} min`}
            </Text>
            {km !== null ? (
              <Text variant="fine" tone="label" weight="500">
                {`· ${formatDistance(km)} away`}
              </Text>
            ) : null}
          </View>
        );
      } else if (current.delivery === 'out-of-zone') {
        title = (
          <Text variant="body" weight="800" tone="chili">
            {`We don't deliver to ${name}${km !== null ? ` · ${formatDistance(km)} away` : ''}`}
          </Text>
        );
      } else {
        title = (
          <Text variant="body" weight="800">
            {`Location needed for ${name}`}
          </Text>
        );
      }
      button =
        current.delivery === 'no-pin' ? (
          <CardButton
            label="Pin on map"
            accessibilityLabel={`Pin ${name} on the map`}
            onPress={() => onPin(current.address.id)}
          />
        ) : (
          <CardButton
            label="Change"
            accessibilityLabel="Change delivery address"
            onPress={onChange}
          />
        );
      break;
    }
  }

  return (
    <View className="px-4 pt-3.5">
      <View className="rounded-lg border border-card-hairline bg-surface">
        <View className="flex-row items-start gap-3 px-4 pt-3.5 pb-3">
          <View className="w-10 h-10 items-center justify-center rounded-md bg-ember-tint">
            <Icon icon={MapPin} className="text-ember" size={19} />
          </View>
          <View className="flex-1">
            {title}
            {detail ? (
              <Text
                variant="fine"
                tone="muted"
                weight="500"
                numberOfLines={2}
                className="mt-0.5"
              >
                {detail}
              </Text>
            ) : null}
          </View>
          {button}
        </View>
        {strip}
      </View>
    </View>
  );
};
