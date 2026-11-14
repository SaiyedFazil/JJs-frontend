import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Switch } from 'heroui-native';
import { CircleCheck, Phone, UserRound } from 'lucide-react-native';
import { Avatar } from '@/components/custom/Avatar';
import { Icon, Text, useClassColor } from '@/components/ui';
import { formatPhone } from '@/lib/address-format';
import { useProfileStore } from '@/store/profile.store';

/**
 * "Add contact details": off sends the customer's own name and number, shown
 * under the switch — with their profile avatar and their verified number —
 * so they know who the rider will call; on asks for the receiver's. The
 * track turns veg green when on, as designed.
 */
export const ContactToggle = ({
  isOn,
  onToggle,
  ownName,
  ownPhone,
}: {
  isOn: boolean;
  onToggle: () => void;
  /** The signed-in customer, sent as the contact while the switch is off. */
  ownName: string;
  ownPhone: string;
}) => {
  const avatarId = useProfileStore(state => state.avatarId);
  const trackOff = useClassColor('text-switch-track-off');
  const trackOn = useClassColor('text-veg');
  const trackColors = useMemo<[string, string] | undefined>(
    () => (trackOff && trackOn ? [trackOff, trackOn] : undefined),
    [trackOff, trackOn],
  );

  return (
    <View className="rounded-lg border border-card-hairline bg-surface px-3.5 py-3">
      <TouchableOpacity
        onPress={onToggle}
        activeOpacity={0.85}
        accessibilityRole="switch"
        accessibilityState={{ checked: isOn }}
        accessibilityLabel="Add contact details"
        className="flex-row items-center gap-3"
      >
        <View className="h-8.5 w-8.5 items-center justify-center rounded-md bg-sunken">
          <Icon
            icon={UserRound}
            className="text-muted"
            size={17}
            strokeWidth={2}
          />
        </View>
        <View className="flex-1">
          <Text variant="fine" weight="700">
            Add contact details
          </Text>
          <Text variant="micro" tone="label" weight="500" className="mt-1">
            Delivering to someone else? Add their name & number
          </Text>
        </View>
        {/* The row is the control; the switch only shows its state. */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Switch
            isSelected={isOn}
            onSelectedChange={onToggle}
            animation={
              trackColors
                ? { backgroundColor: { value: trackColors } }
                : undefined
            }
          />
        </View>
      </TouchableOpacity>

      {isOn ? null : (
        <View
          accessible
          accessibilityLabel={`The rider will call you: ${ownName}, ${formatPhone(ownPhone)}`}
          className="mt-3 border-t border-row-divider pt-3"
        >
          <View className="flex-row items-center gap-3">
            <Avatar id={avatarId} size={40} />
            <View className="flex-1">
              <View className="flex-row items-center gap-1.5">
                <Text
                  variant="body"
                  weight="700"
                  numberOfLines={1}
                  className="shrink"
                >
                  {ownName}
                </Text>
                <View className="rounded-pill bg-tile-pool px-2 py-0.5">
                  <Text variant="micro" tone="info" weight="800">
                    You
                  </Text>
                </View>
              </View>
              <View className="mt-0.5 flex-row items-center gap-1">
                <Icon
                  icon={Phone}
                  className="text-muted"
                  size={12}
                  strokeWidth={2.2}
                />
                <Text variant="fine" tone="ink-soft" weight="600">
                  {formatPhone(ownPhone)}
                </Text>
              </View>
            </View>
            <Icon
              icon={CircleCheck}
              className="text-veg"
              size={18}
              strokeWidth={2.2}
            />
          </View>
          <Text variant="micro" tone="label" weight="500" className="mt-2">
            Our rider will call you on this number
          </Text>
        </View>
      )}
    </View>
  );
};
