import React, { useEffect } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { LocateFixed } from 'lucide-react-native';
import { Icon, Text } from '@/components/ui';

/** The locate badge, and how far each pulse ring grows past it. */
const BADGE = 64;
const RING_GROWTH = 1.4;
const PULSE_MS = 1800;

/** One ring of the pulse: it grows out of the badge and fades as it goes. */
const PulseRing = ({ progress }: { progress: SharedValue<number> }) => {
  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + RING_GROWTH * progress.value }],
    opacity: 0.35 * (1 - progress.value),
  }));
  return (
    <Animated.View
      style={[styles.ring, ring]}
      className="rounded-pill bg-ember"
    />
  );
};

/**
 * "Locating you…" over the map picker while the opening GPS fix is on its
 * way: the map shows through a canvas veil, a locate badge pulses, and the
 * customer can stop waiting and set the spot themselves. It fades away as the
 * map flies to the fix.
 */
export const FindingYou = ({ onSkip }: { onSkip: () => void }) => {
  const first = useSharedValue(0);
  const second = useSharedValue(0);

  useEffect(() => {
    const pulse = () =>
      withRepeat(
        withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.quad) }),
        -1,
      );
    first.value = pulse();
    second.value = withDelay(PULSE_MS / 2, pulse());
    return () => {
      cancelAnimation(first);
      cancelAnimation(second);
    };
  }, [first, second]);

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(300)}
      accessibilityLiveRegion="polite"
      style={StyleSheet.absoluteFill}
      className="items-center justify-center px-lg"
    >
      {/* Layout-only: a see-through veil, so the map stays faintly visible. */}
      <View
        style={[StyleSheet.absoluteFill, styles.veil]}
        className="bg-canvas"
      />

      <View style={styles.badgeBox} className="items-center justify-center">
        <PulseRing progress={first} />
        <PulseRing progress={second} />
        <View
          style={styles.badge}
          className="items-center justify-center rounded-pill bg-ember shadow-ember-glow"
        >
          <Icon
            icon={LocateFixed}
            className="text-on-ember"
            size={28}
            strokeWidth={2.2}
          />
        </View>
      </View>

      <Text variant="item" weight="800" className="mt-5 text-center">
        Locating you…
      </Text>
      <Text
        variant="fine"
        tone="ink-soft"
        weight="500"
        className="mt-1 text-center"
      >
        Finding your current location for a precise delivery
      </Text>

      <TouchableOpacity
        onPress={onSkip}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Set the location on the map instead"
        hitSlop={8}
        className="mt-5 rounded-pill border border-ember bg-surface px-4 py-2"
      >
        <Text variant="fine" tone="ember" weight="800">
          Set it on the map instead
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

/** Layout-only: the pulse's geometry, and the veil's strength. */
const styles = StyleSheet.create({
  veil: { opacity: 0.86 },
  badgeBox: { width: BADGE, height: BADGE },
  badge: { width: BADGE, height: BADGE },
  ring: { position: 'absolute', width: BADGE, height: BADGE },
});
