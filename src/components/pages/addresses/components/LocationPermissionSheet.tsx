import React, { useCallback, useEffect, useRef } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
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

/** A drag past this share of the sheet's height, or a flick, closes it. */
const CLOSE_SHARE = 0.3;
const CLOSE_VELOCITY = 900;
/** Dragged upwards, the sheet gives a little and springs back. */
const OVERDRAG = 0.15;
const OPEN_MS = 280;
const CLOSE_MS = 220;
const SNAP_BACK = { damping: 22, stiffness: 260, mass: 0.8 };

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
 *
 * A bottom sheet like any other: it slides up over a dimming scrim, follows
 * the finger when dragged, and a drag far enough down — or a flick — closes
 * it, as does the scrim or Android back. Short of that, it springs back.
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
  const { height: windowHeight } = useWindowDimensions();
  const copy = COPY[variant];
  const onTeal = useClassColor('text-on-ember');

  /** How far the sheet sits below its open position: off-screen until it opens. */
  const offset = useSharedValue(windowHeight);
  /** The sheet's own height, once laid out; the window's until then. */
  const sheetHeight = useSharedValue(windowHeight);

  useEffect(() => {
    offset.value = withTiming(0, {
      duration: OPEN_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [offset]);

  // The sheet slides away first, then the caller unmounts it.
  const closing = useRef(false);
  const finishClose = useCallback(() => {
    onClose();
  }, [onClose]);
  const dismiss = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    offset.value = withTiming(
      sheetHeight.value,
      { duration: CLOSE_MS, easing: Easing.in(Easing.cubic) },
      finished => {
        if (finished) scheduleOnRN(finishClose);
      },
    );
  }, [finishClose, offset, sheetHeight]);

  const pan = usePanGesture({
    // Vertical drags only, so the buttons keep their taps.
    activeOffsetY: [-8, 8],
    onUpdate: event => {
      'worklet';
      const y = event.translationY;
      offset.value = y >= 0 ? y : y * OVERDRAG;
    },
    onDeactivate: event => {
      'worklet';
      const height = sheetHeight.value;
      if (
        event.translationY > height * CLOSE_SHARE ||
        event.velocityY > CLOSE_VELOCITY
      ) {
        offset.value = withTiming(
          height,
          { duration: CLOSE_MS, easing: Easing.out(Easing.cubic) },
          finished => {
            if (finished) scheduleOnRN(finishClose);
          },
        );
      } else {
        offset.value = withSpring(0, SNAP_BACK);
      }
    },
  });

  const sheetMotion = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
  }));
  // The scrim lightens as the sheet goes down.
  const scrimFade = useAnimatedStyle(() => ({
    opacity: interpolate(offset.value, [0, sheetHeight.value], [1, 0], 'clamp'),
  }));

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={dismiss}
    >
      {/* A Modal is its own window on Android: gestures need their own root. */}
      <GestureHandlerRootView style={styles.root}>
        <View className="flex-1 justify-end">
          <AnimatedPressable
            style={[StyleSheet.absoluteFill, scrimFade]}
            className="bg-scrim"
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={dismiss}
          />

          <GestureDetector gesture={pan}>
            <Animated.View
              onLayout={event => {
                sheetHeight.value = event.nativeEvent.layout.height;
              }}
              accessibilityViewIsModal
              className="rounded-t-sheet bg-surface px-5.5 pt-6 items-center"
              // Layout-only: the gesture-bar inset is a runtime value.
              style={[sheetMotion, { paddingBottom: insets.bottom + 26 }]}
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
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
};

const styles = StyleSheet.create({ root: { flex: 1 } });
