import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Switch } from 'heroui-native';
import { UserRound } from 'lucide-react-native';
import { Icon, Text, useClassColor } from '@/components/ui';

/**
 * "Add contact details": off sends the customer's own name and number; on
 * asks for the receiver's. The track turns veg green when on, as designed.
 */
export const ContactToggle = ({
  isOn,
  onToggle,
}: {
  isOn: boolean;
  onToggle: () => void;
}) => {
  const trackOff = useClassColor('text-switch-track-off');
  const trackOn = useClassColor('text-veg');
  const trackColors = useMemo<[string, string] | undefined>(
    () => (trackOff && trackOn ? [trackOff, trackOn] : undefined),
    [trackOff, trackOn],
  );

  return (
    <TouchableOpacity
      onPress={onToggle}
      activeOpacity={0.85}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel="Add contact details"
      className="flex-row items-center gap-3 rounded-lg border border-card-hairline bg-surface px-3.5 py-3"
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
  );
};
