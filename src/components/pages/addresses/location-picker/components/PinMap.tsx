import React, {
  forwardRef,
  type ReactNode,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import MapView, {
  PROVIDER_DEFAULT,
  PROVIDER_GOOGLE,
  type Details,
  type Region,
} from 'react-native-maps';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, {
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner } from 'heroui-native';
import { LocateFixed } from 'lucide-react-native';
import { Icon, Text, useClassColor } from '@/components/ui';
import { STREET_DELTA } from '@/constants/map';
import { FindingYou } from './FindingYou';
import type { Coordinates } from '@/types/address.types';

export interface PinMapHandle {
  /** Animates the map so this spot sits under the pin. */
  moveTo(at: Coordinates): void;
}

const PIN_WIDTH = 38;
const PIN_HEIGHT = 46;
/** How far the pin lifts while the map is dragged. */
const LIFT = 8;
/** How far the bottom card's rounded top overlaps the map's bottom edge. */
const CARD_OVERLAP = 16;
/** The gap between the map's controls and the edges they sit against. */
const CHROME_GAP = 12;
/** Room either side of the pin for the floating hint to centre in. */
const BUBBLE_HALF_WIDTH = 160;
/**
 * The map's own padding, the same top and bottom so its centre — the pin —
 * stays put, while Google's logo rises clear of the card's rounded edge.
 */
const LOGO_CLEARANCE = CARD_OVERLAP + 6;
const MAP_PADDING = {
  top: LOGO_CLEARANCE,
  bottom: LOGO_CLEARANCE,
  left: 0,
  right: 0,
};

const regionAt = (at: Coordinates, delta = STREET_DELTA): Region => ({
  ...at,
  latitudeDelta: delta,
  longitudeDelta: delta,
});

/** The ember pin, its tip on the map's centre. Drawn in React, so it never drifts. */
const CentrePin = ({
  lifted,
  bubble,
}: {
  lifted: { value: number };
  /** A label floating just above the pin, lifted with it. */
  bubble: ReactNode;
}) => {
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
      {bubble ? (
        <Animated.View style={[styles.bubble, pin]}>{bubble}</Animated.View>
      ) : null}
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
 * The map picker's map, as designed: a live Google map (Apple Maps on iOS)
 * filling the screen above the bottom card, moving under a fixed centre pin;
 * "Move the map…" floating over the pin until the map is touched; the search
 * bar across the top; and Locate me. While the opening fix is on its way,
 * "Locating you…" covers the map instead of the pin. Always the light map style — the app
 * renders one palette in both device schemes.
 */
export const PinMap = forwardRef<
  PinMapHandle,
  {
    initialCenter: Coordinates;
    /** How much the opening view shows: a street, or the area around the kitchen. */
    initialDelta: number;
    /** The map stopped; isGesture is false for the app's own moves. */
    onSettled: (center: Coordinates, isGesture: boolean) => void;
    /** A drag began (once per drag). */
    onDragStart: () => void;
    onLocateMe: () => void;
    /** Locate me is finding the device: it shows a spinner and ignores taps. */
    isLocating: boolean;
    /** Across the top, under the status bar: the search bar with its back button. */
    topBar: ReactNode;
    /**
     * The opening GPS fix is on its way: the map waits under "Locating you…",
     * with no pin on a spot nobody chose. Skipping lets the customer set it.
     */
    findingYou: { onSkip: () => void } | null;
  }
>(
  (
    {
      initialCenter,
      initialDelta,
      onSettled,
      onDragStart,
      onLocateMe,
      isLocating,
      topBar,
      findingYou,
    },
    ref,
  ) => {
    const insets = useSafeAreaInsets();
    const map = useRef<MapView>(null);
    const lifted = useSharedValue(0);
    const dragging = useRef(false);
    // "Move the map…" teaches the gesture; once the map is touched it has done its job.
    const [showHint, setShowHint] = useState(true);
    const hideHint = useCallback(() => setShowHint(false), []);

    useImperativeHandle(ref, () => ({
      moveTo: at => map.current?.animateToRegion(regionAt(at), 350),
    }));

    const handleChange = (_region: Region, details: Details) => {
      if (details?.isGesture === false) return;
      lifted.value = withTiming(1, { duration: 120 });
      if (!dragging.current) {
        dragging.current = true;
        hideHint();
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
      // The pin stays on the view's centre, which is the region's centre.
      <View
        onTouchStart={showHint ? hideHint : undefined}
        className="flex-1 overflow-hidden bg-sunken"
      >
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          provider={
            Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT
          }
          userInterfaceStyle="light"
          initialRegion={regionAt(initialCenter, initialDelta)}
          mapPadding={MAP_PADDING}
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

        {findingYou ? <FindingYou onSkip={findingYou.onSkip} /> : null}

        {findingYou ? null : (
          <CentrePin
            lifted={lifted}
            bubble={
              showHint ? (
                <Animated.View
                  exiting={FadeOut.duration(200)}
                  className="rounded-md bg-hero px-3 py-2"
                >
                  <Text variant="micro" weight="700" tone="on-hero">
                    Move the map to set your exact spot
                  </Text>
                </Animated.View>
              ) : null
            }
          />
        )}

        {/* Layout-only: the chrome clears the status bar above and the
            card's rounded edge below, both runtime or overlap values. */}
        <View
          pointerEvents="box-none"
          style={[
            StyleSheet.absoluteFill,
            {
              paddingTop: insets.top + CHROME_GAP,
              paddingBottom: CARD_OVERLAP + CHROME_GAP,
            },
          ]}
          className="px-4"
        >
          {topBar}

          {/* Locate me, on the map's lower-right corner. */}
          <View
            pointerEvents="box-none"
            className="flex-1 items-end justify-end"
          >
            {findingYou ? null : (
              <TouchableOpacity
                onPress={onLocateMe}
                disabled={isLocating}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Locate me"
                accessibilityHint="Moves the map to where you are"
                accessibilityState={{ busy: isLocating }}
                hitSlop={6}
                className="h-10 w-10 items-center justify-center rounded-md bg-surface shadow-e2"
              >
                {isLocating ? (
                  <Spinner size="sm" />
                ) : (
                  <Icon
                    icon={LocateFixed}
                    className="text-info"
                    size={20}
                    strokeWidth={2.2}
                  />
                )}
              </TouchableOpacity>
            )}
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
  /** Centred on the pin's tip, its bottom edge a little above the pin's head. */
  bubble: {
    position: 'absolute',
    left: -BUBBLE_HALF_WIDTH,
    width: BUBBLE_HALF_WIDTH * 2,
    bottom: PIN_HEIGHT + 10,
    alignItems: 'center',
  },
  shadow: {
    position: 'absolute',
    left: -13,
    top: -3,
    width: 26,
    height: 8,
  },
});
