import React, { useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Spinner } from 'heroui-native';
import { LocateFixed } from 'lucide-react-native';
import { Icon, Text, useClassColor } from '@/components/ui';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type SheetVariant = 'ask' | 'blocked' | 'services-off';

const COPY: Record<
  SheetVariant,
  { title: string; body: string; primary: string }
> = {
  ask: {
    title: 'Turn on location?',
    body: "JJ's Kitchen needs your location to detect your address automatically and deliver accurately.",
    primary: 'Allow location access',
  },
  blocked: {
    title: "Location is off for JJ's Kitchen",
    body: "Allow location for JJ's Kitchen in your phone's settings, then come back.",
    primary: 'Open settings',
  },
  'services-off': {
    title: "Your phone's location is off",
    body: "Turn on your phone's location so we can find your address.",
    primary: 'Turn on location',
  },
};

/** The teal well's ring: grows from half size to 2.4× while it fades, every 2 s. */
const PingRing = () => {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 2000, easing: Easing.out(Easing.ease) }),
      -1,
      false,
    );
  }, [progress]);

  const ring = useAnimatedStyle(() => ({
    opacity: 0.6 * (1 - progress.value),
    transform: [{ scale: 0.5 + 1.9 * progress.value }],
  }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, ring]}
      className="rounded-pill bg-info/25"
    />
  );
};

/**
 * The app's own explanation before Android's location prompt, as designed,
 * and the two dead ends after it: location blocked for the app, or switched
 * off on the phone. Each offers "Enter address manually".
 */
export const LocationPermissionSheet = ({
  variant,
  isBusy,
  onPrimary,
  onManual,
  onClose,
}: {
  variant: SheetVariant;
  isBusy: boolean;
  onPrimary: () => void;
  onManual: () => void;
  onClose: () => void;
}) => {
  const insets = useSafeAreaInsets();
  const copy = COPY[variant];
  const onTeal = useClassColor('text-on-ember');

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end">
        <AnimatedPressable
          entering={FadeIn.duration(180)}
          style={StyleSheet.absoluteFill}
          className="bg-scrim"
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
        />

        <View
          className="rounded-t-sheet bg-surface px-5.5 pt-6 items-center"
          // Layout-only: the gesture-bar inset is a runtime value.
          style={{ paddingBottom: insets.bottom + 26 }}
        >
          <View className="mb-5 h-1 w-10 rounded-sm bg-border-strong" />

          <View className="mb-4.5 h-18 w-18 items-center justify-center rounded-pill bg-tile-pool">
            <PingRing />
            <Icon
              icon={LocateFixed}
              className="text-info"
              size={34}
              strokeWidth={2}
            />
          </View>

          <Text variant="h2" weight="700" className="text-center">
            {copy.title}
          </Text>
          <Text
            variant="body"
            tone="ink-soft"
            className="mt-2 mb-5.5 max-w-70 text-center"
          >
            {copy.body}
          </Text>

          <TouchableOpacity
            onPress={onPrimary}
            disabled={isBusy}
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel={copy.primary}
            accessibilityState={{ disabled: isBusy, busy: isBusy }}
            className="mb-2.5 h-14 w-full flex-row items-center justify-center gap-2 rounded-lg bg-info"
          >
            {isBusy ? <Spinner size="sm" color={onTeal} /> : null}
            <Text variant="body" weight="800" tone="on-ember">
              {copy.primary}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onManual}
            activeOpacity={0.8}
            accessibilityRole="button"
            className="w-full items-center py-2.5"
          >
            <Text variant="body" weight="700" tone="label">
              Enter address manually
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};
