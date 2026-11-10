import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Briefcase, Home, MapPin, type LucideIcon } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';
import type { AddressLabel } from '@/types/address.types';

const OPTIONS: { label: AddressLabel; title: string; icon: LucideIcon }[] = [
  { label: 'home', title: 'Home', icon: Home },
  { label: 'work', title: 'Office', icon: Briefcase },
  { label: 'other', title: 'Other', icon: MapPin },
];

/** SAVE AS: three chips, as designed. "Office" is the API's `work`. */
export const SaveAsPicker = ({
  value,
  onChange,
}: {
  value: AddressLabel;
  onChange: (label: AddressLabel) => void;
}) => (
  <View>
    <Text variant="caption" tone="muted" className="mb-2 ml-xs">
      Save as
    </Text>
    <View className="flex-row gap-2.5" accessibilityRole="radiogroup">
      {OPTIONS.map(option => {
        const isOn = option.label === value;
        return (
          <TouchableOpacity
            key={option.label}
            onPress={() => onChange(option.label)}
            activeOpacity={0.85}
            accessibilityRole="radio"
            accessibilityState={{ checked: isOn }}
            accessibilityLabel={option.title}
            className={`flex-1 items-center gap-1.5 rounded-lg border-[1.5px] py-3 ${
              isOn ? 'border-ember bg-ember-wash' : 'border-hairline bg-surface'
            }`}
          >
            {isOn ? (
              <Icon
                icon={option.icon}
                className="text-ember"
                size={17}
                strokeWidth={2}
              />
            ) : (
              <Icon
                icon={option.icon}
                className="text-muted"
                size={17}
                strokeWidth={2}
              />
            )}
            <Text
              variant="fine"
              weight="700"
              tone={isOn ? 'ember-pressed' : 'ink-soft'}
            >
              {option.title}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
);
