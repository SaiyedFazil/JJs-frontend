import React, { useMemo } from 'react';
import { useWindowDimensions, View, type ViewStyle } from 'react-native';
import { MapPin, Plus } from 'lucide-react-native';
import { Button, Icon, Text } from '@/components/ui';

/** The illustration's largest and smallest size, in dp. */
const MAX_ART = 168;
const MIN_ART = 124;

/** A circle of diameter `d`, centred in a square of side `box`. */
const centred = (box: number, d: number): ViewStyle => ({
  position: 'absolute',
  width: d,
  height: d,
  borderRadius: d / 2,
  left: (box - d) / 2,
  top: (box - d) / 2,
});

/** A small circle of diameter `d` at a fraction of the square's side. */
const dot = (
  box: number,
  d: number,
  x: number,
  y: number,
  opacity: number,
): ViewStyle => ({
  position: 'absolute',
  width: d,
  height: d,
  borderRadius: d / 2,
  left: box * x - d / 2,
  top: box * y - d / 2,
  opacity,
});

/**
 * Every size and offset of the illustration, from the screen: it scales with
 * the phone's width and height, so it never crowds the text on a small screen.
 * Layout-only runtime values; every colour still comes from a token class.
 */
const useArtGeometry = () => {
  const { width, height } = useWindowDimensions();
  return useMemo(() => {
    const size = Math.round(
      Math.max(MIN_ART, Math.min(MAX_ART, width * 0.42, height * 0.21)),
    );
    const well = Math.round(size * 0.46);
    const badge = Math.round(well * 0.36);
    const wellOffset = (size - well) / 2;
    return {
      size,
      pin: Math.round(well * 0.46),
      plus: Math.round(badge * 0.55),
      frame: { width: size, height: size, marginBottom: 22 } as ViewStyle,
      // The outer ring is the same tint as the middle one, faded, so the two
      // read as soft steps of one colour on the cream canvas.
      outer: { ...centred(size, size), opacity: 0.4 } as ViewStyle,
      middle: centred(size, size * 0.72),
      well: centred(size, well),
      // The "+" badge rests on the well's lower-right edge, in a white ring.
      badgeRing: {
        position: 'absolute',
        width: badge + 6,
        height: badge + 6,
        borderRadius: (badge + 6) / 2,
        left: wellOffset + well * 0.78 - 3,
        top: wellOffset + well * 0.78 - 3,
      } as ViewStyle,
      badge: {
        width: badge,
        height: badge,
        borderRadius: badge / 2,
      } as ViewStyle,
      dots: [
        dot(size, 9, 0.12, 0.3, 0.35),
        dot(size, 6, 0.86, 0.18, 0.5),
        dot(size, 11, 0.9, 0.7, 0.25),
        dot(size, 6, 0.2, 0.84, 0.35),
      ],
      textWidth: Math.min(300, width - 64),
    };
  }, [width, height]);
};

/**
 * The saved-address list with nothing in it: a pin on soft ember rings with
 * an "add" badge, the headline, a short invitation, the three kinds of place
 * a customer can save, and one clear action. Presentation only — the action
 * is the list's own "Add new address".
 */
export const EmptyAddresses = ({ onAdd }: { onAdd: () => void }) => {
  const art = useArtGeometry();

  return (
    <View className="items-center px-2 pt-4 pb-4">
      <View style={art.frame} accessibilityElementsHidden>
        <View style={art.outer} className="bg-ember-tint" />
        <View style={art.middle} className="bg-ember-tint" />

        <View style={art.dots[0]} className="bg-ember" />
        <View style={art.dots[1]} className="bg-ember" />
        <View style={art.dots[2]} className="bg-info" />
        <View style={art.dots[3]} className="bg-info" />

        <View
          style={art.well}
          className="items-center justify-center bg-surface shadow-e2"
        >
          <Icon
            icon={MapPin}
            className="text-ember"
            size={art.pin}
            strokeWidth={2}
          />
        </View>
        <View
          style={art.badgeRing}
          className="items-center justify-center bg-surface"
        >
          <View
            style={art.badge}
            className="items-center justify-center bg-ember"
          >
            <Icon
              icon={Plus}
              className="text-on-ember"
              size={art.plus}
              strokeWidth={3}
            />
          </View>
        </View>
      </View>

      <Text
        variant="h2"
        weight="700"
        accessibilityRole="header"
        className="text-center"
      >
        No saved addresses yet
      </Text>
      <Text
        variant="body"
        tone="ink-soft"
        style={{ maxWidth: art.textWidth }}
        className="mt-2 text-center"
      >
        Add your first delivery address so we know where to bring the smoky
        goodness.
      </Text>

      <View className="mt-5 w-full">
        <Button
          label="Add an address"
          onPress={onAdd}
          icon={
            <Icon
              icon={Plus}
              className="text-on-ember"
              size={19}
              strokeWidth={2.4}
            />
          }
        />
      </View>
    </View>
  );
};
