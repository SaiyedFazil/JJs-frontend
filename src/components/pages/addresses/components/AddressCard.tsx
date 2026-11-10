import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import {
  Briefcase,
  Check,
  Home,
  MapPin,
  Pencil,
  Trash2,
  type LucideIcon,
} from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';
import { PillButton } from '@/components/custom/PillButton';
import {
  addressLine,
  addressTitle,
  deliveryStatusOf,
  formatDistance,
  receiverLine,
} from '@/lib/address-format';
import type { Address } from '@/types/address.types';

/** Each type's tile and glyph, spelled out so Tailwind emits every class. */
const TYPE_TILE: Record<
  Address['label'],
  { tile: string; icon: LucideIcon; glyph: string }
> = {
  home: { tile: 'bg-ember-tint', icon: Home, glyph: 'text-ember' },
  work: { tile: 'bg-tile-pool', icon: Briefcase, glyph: 'text-info' },
  other: { tile: 'bg-tile-wheat', icon: MapPin, glyph: 'text-tile-gold' },
};

const CardAction = ({
  icon,
  label,
  accessibilityLabel,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.8}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    hitSlop={{ top: 6, bottom: 6 }}
    className="flex-row items-center gap-1.5 rounded-md border border-card-hairline bg-surface px-3 py-2"
  >
    <Icon icon={icon} className="text-ink-soft" size={13} strokeWidth={2} />
    <Text variant="micro" tone="ink-soft" weight="700">
      {label}
    </Text>
  </TouchableOpacity>
);

/**
 * One saved address, as designed: radio, type tile, title, the one-line
 * address, the receiver when it isn't the customer, then Edit and Delete.
 * The chosen card has the ember border and the green CURRENTLY SELECTED
 * badge. An address we can't deliver to is muted and says why; one with no
 * map pin offers "Pin on map".
 */
export const AddressCard = ({
  address,
  ownPhone,
  isChosen,
  isUndeliverableDefault,
  onPress,
  onEdit,
  onDelete,
  onPin,
}: {
  address: Address;
  ownPhone: string;
  isChosen: boolean;
  /** The server's default when we can't deliver there: shows "Current address". */
  isUndeliverableDefault: boolean;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onPin: () => void;
}) => {
  const title = addressTitle(address);
  const status = deliveryStatusOf(address);
  const receiver = receiverLine(address, ownPhone);
  const type = TYPE_TILE[address.label];
  const isDeliverable = status === 'deliverable';
  const muted = isDeliverable ? '' : 'opacity-60';

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="radio"
      accessibilityState={{ checked: isChosen, disabled: !isDeliverable }}
      accessibilityLabel={`${title}, ${addressLine(address)}`}
      className={`relative rounded-xl border-[1.5px] bg-surface px-4 py-3.5 ${
        isChosen
          ? 'border-ember shadow-ember-glow'
          : 'border-card-hairline shadow-e1'
      }`}
    >
      {isChosen ? (
        <View className="absolute -top-2.5 right-4 flex-row items-center gap-1 rounded-sm bg-veg px-2 py-1">
          <Icon
            icon={Check}
            className="text-on-ember"
            size={9}
            strokeWidth={3.4}
          />
          <Text variant="micro" weight="800" tone="on-ember">
            CURRENTLY SELECTED
          </Text>
        </View>
      ) : null}

      <View className="flex-row gap-3">
        <View
          className={`mt-0.5 h-5.5 w-5.5 items-center justify-center rounded-pill border-2 ${
            isChosen ? 'border-ember' : 'border-control-off'
          } ${isDeliverable ? '' : 'opacity-40'}`}
        >
          {isChosen ? (
            <View className="h-2.75 w-2.75 rounded-pill bg-ember" />
          ) : null}
        </View>

        <View className="flex-1">
          <View className={`mb-1.5 flex-row items-center gap-2 ${muted}`}>
            <View
              className={`h-6.5 w-6.5 items-center justify-center rounded-md ${type.tile}`}
            >
              <Icon
                icon={type.icon}
                className={type.glyph}
                size={14}
                strokeWidth={2}
              />
            </View>
            <Text
              variant="body"
              weight="800"
              numberOfLines={1}
              className="shrink"
            >
              {title}
            </Text>
            {isUndeliverableDefault ? (
              <View className="rounded-sm bg-sunken px-2 py-0.5">
                <Text variant="micro" tone="label" weight="700">
                  Current address
                </Text>
              </View>
            ) : null}
          </View>

          <Text
            variant="fine"
            tone="ink-soft"
            weight="500"
            numberOfLines={2}
            className={muted}
          >
            {addressLine(address)}
          </Text>

          {status === 'deliverable' && address.distanceKm !== null ? (
            <Text variant="fine" tone="label" weight="500" className="mt-0.5">
              {`${formatDistance(address.distanceKm)} away`}
            </Text>
          ) : null}
          {status === 'out-of-zone' && address.distanceKm !== null ? (
            <Text variant="fine" tone="chili" weight="700" className="mt-1">
              {`We don't deliver here yet · ${formatDistance(address.distanceKm)} away`}
            </Text>
          ) : null}

          {receiver ? (
            <Text
              variant="micro"
              tone="label"
              weight="600"
              className={`mt-1.5 ${muted}`}
            >
              {receiver}
            </Text>
          ) : null}

          {status === 'no-pin' ? (
            <View className="mt-2 flex-row items-center gap-2.5">
              <Text variant="fine" tone="chili" weight="700">
                Location needed
              </Text>
              <PillButton
                label="Pin on map"
                variant="ember-outline"
                size="sm"
                icon={
                  <Icon
                    icon={MapPin}
                    className="text-ember"
                    size={13}
                    strokeWidth={2.2}
                  />
                }
                onPress={onPin}
              />
            </View>
          ) : null}

          <View className="mt-3 flex-row gap-2">
            <CardAction
              icon={Pencil}
              label="Edit"
              accessibilityLabel={`Edit ${title}`}
              onPress={onEdit}
            />
            <CardAction
              icon={Trash2}
              label="Delete"
              accessibilityLabel={`Delete ${title}`}
              onPress={onDelete}
            />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};
