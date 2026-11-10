import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import MapView, {
  PROVIDER_DEFAULT,
  PROVIDER_GOOGLE,
  type Details,
  type Region,
} from 'react-native-maps';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner } from 'heroui-native';
import { ChevronLeft, LocateFixed } from 'lucide-react-native';
import { Icon, Text, useClassColor } from '@/components/ui';
import { MAP_HEIGHT, STREET_DELTA } from '@/constants/map';
import type { Coordinates } from '@/types/address.types';

export interface PinMapHandle {
  /** Animates the map so this spot sits under the pin. */
  moveTo(at: Coordinates): void;
}

const PIN_WIDTH = 38;
const PIN_HEIGHT = 46;
/** How far the pin lifts while the map is dragged. */
const LIFT = 8;

const regionAt = (at: Coordinates): Region => ({
  ...at,
  latitudeDelta: STREET_DELTA,
  longitudeDelta: STREET_DELTA,
});

/** The ember pin, its tip on the map's centre. Drawn in React, so it never drifts. */
const CentrePin = ({ lifted }: { lifted: { value: number } }) => {
  const ember = useClassColor('text-ember');
  const white = useClassColor('text-on-ember');

  const pin = useAnimatedStyle(() => ({
    transform: [{ translateY: -LIFT * lifted.value }],
  }));
  const shadow = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.4 * lifted.value }],
    opacity: 1 - 0.4 * lifted.value,
  }));

  return (
    <View pointerEvents="none" style={styles.centre}>
      <Animated.View
        style={[styles.shadow, shadow]}
        className="rounded-pill bg-scrim"
      />
      <Animated.View style={[styles.pin, pin]}>
        <Svg width={PIN_WIDTH} height={PIN_HEIGHT} viewBox="0 0 38 46">
          <Path
            d="M19 45C19 45 34 28 34 16A15 15 0 1 0 4 16C4 28 19 45 19 45Z"
            fill={ember}
            stroke={white}
            strokeWidth={2.5}
          />
          <Circle cx={19} cy={16} r={5.5} fill={white} />
        </Svg>
      </Animated.View>
    </View>
  );
};

/**
 * The map across the top of the address form, as designed: a live Google
 * map (Apple Maps on iOS) that moves under a fixed centre pin, the "Move the
 * map" chip, a back button and Locate me. Always the light map style — the
 * app renders one palette in both device schemes.
 */
export const PinMap = forwardRef<
  PinMapHandle,
  {
    initialCenter: Coordinates;
    /** The map stopped; isGesture is false for the app's own moves. */
    onSettled: (center: Coordinates, isGesture: boolean) => void;
    /** A drag began (once per drag). */
    onDragStart: () => void;
    onLocateMe: () => void;
    /** Locate me is finding the device: it shows a spinner and ignores taps. */
    isLocating: boolean;
    onBack: () => void;
  }
>(
  (
    { initialCenter, onSettled, onDragStart, onLocateMe, isLocating, onBack },
    ref,
  ) => {
    const insets = useSafeAreaInsets();
    const map = useRef<MapView>(null);
    const lifted = useSharedValue(0);
    const dragging = useRef(false);

    useImperativeHandle(ref, () => ({
      moveTo: at => map.current?.animateToRegion(regionAt(at), 350),
    }));

    const handleChange = (_region: Region, details: Details) => {
      if (details?.isGesture === false) return;
      lifted.value = withTiming(1, { duration: 120 });
      if (!dragging.current) {
        dragging.current = true;
        onDragStart();
      }
    };
    const handleComplete = (region: Region, details: Details) => {
      dragging.current = false;
      lifted.value = withTiming(0, { duration: 160 });
      onSettled(
        { latitude: region.latitude, longitude: region.longitude },
        details?.isGesture ?? true,
      );
    };

    return (
      // Layout-only: the map runs under the status bar, so it is the designed
      // height plus the runtime inset. The pin stays on the view's centre,
      // which is the region's centre.
      <View
        style={{ height: MAP_HEIGHT + insets.top }}
        className="overflow-hidden bg-sunken"
      >
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          provider={
            Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT
          }
          userInterfaceStyle="light"
          initialRegion={regionAt(initialCenter)}
          onRegionChange={handleChange}
          onRegionChangeComplete={handleComplete}
          toolbarEnabled={false}
          showsCompass={false}
          zoomControlEnabled={false}
          showsMyLocationButton={false}
          showsUserLocation={false}
          rotateEnabled={false}
          pitchEnabled={false}
        />

        <CentrePin lifted={lifted} />

        {/* Layout-only: the chrome clears the status bar, a runtime inset. */}
        <View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 12 }]}
          className="px-4 pb-4"
        >
          <View pointerEvents="box-none" className="flex-row items-center">
            <TouchableOpacity
              onPress={onBack}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              className="h-10 w-10 items-center justify-center rounded-md bg-surface shadow-e2"
            >
              <Icon
                icon={ChevronLeft}
                className="text-ink-strong"
                size={20}
                strokeWidth={2.2}
              />
            </TouchableOpacity>
            <View pointerEvents="none" className="flex-1 items-center pr-10">
              <View className="rounded-md bg-hero px-3 py-2">
                <Text variant="micro" weight="700" tone="on-hero">
                  Move the map to set your exact spot
                </Text>
              </View>
            </View>
          </View>

          <View
            pointerEvents="box-none"
            className="flex-1 items-end justify-end"
          >
            <TouchableOpacity
              onPress={onLocateMe}
              disabled={isLocating}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Locate me"
              accessibilityState={{ busy: isLocating }}
              className="flex-row items-center gap-1.5 rounded-md bg-surface px-3 py-2.5 shadow-e2"
            >
              {isLocating ? (
                <Spinner size="sm" />
              ) : (
                <Icon
                  icon={LocateFixed}
                  className="text-info"
                  size={15}
                  strokeWidth={2.2}
                />
              )}
              <Text variant="micro" weight="800" tone="info">
                Locate me
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  },
);

PinMap.displayName = 'PinMap';

/** Layout-only: the pin's tip must sit exactly on the map's centre point. */
const styles = StyleSheet.create({
  centre: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 0,
    height: 0,
  },
  pin: {
    position: 'absolute',
    left: -PIN_WIDTH / 2,
    top: -PIN_HEIGHT,
  },
  shadow: {
    position: 'absolute',
    left: -13,
    top: -3,
    width: 26,
    height: 8,
  },
});
