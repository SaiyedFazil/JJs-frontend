import React, { useMemo, useRef, useState } from 'react';
import { Animated, PixelRatio, StyleSheet, View } from 'react-native';
import { ImageTile, Text } from '@/components/ui';
import { resizedImage } from '@/lib/cloudinary';
import { usePhotoLoaded } from '../hooks/use-photo-window';

const FADE_MS = 200;

/**
 * A dish's photo on the menu. The cuisine tile is always underneath: it is
 * what shows until the row comes near the screen (the photo window), while
 * the photo downloads, if it fails, and for a dish with no photo at all.
 * Once near, a copy resized to this box fades in over it.
 */
export const LazyDishPhoto = ({
  dishId,
  image,
  tileKey,
  widthDp,
  heightDp,
  isSoldOut,
}: {
  dishId: string;
  image: string | null;
  /** ImageTile's key for the dish's category (tileKeyFor). */
  tileKey: string;
  widthDp: number;
  heightDp: number;
  isSoldOut: boolean;
}) => {
  const isNear = usePhotoLoaded(dishId);
  const [failed, setFailed] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;

  const source = useMemo(
    () =>
      image
        ? {
            uri: resizedImage(
              image,
              PixelRatio.getPixelSizeForLayoutSize(widthDp),
              PixelRatio.getPixelSizeForLayoutSize(heightDp),
            ),
          }
        : null,
    [image, widthDp, heightDp],
  );

  const fadeIn = () =>
    Animated.timing(opacity, {
      toValue: 1,
      duration: FADE_MS,
      useNativeDriver: true,
    }).start();

  return (
    <View className="w-full h-full">
      <ImageTile categoryId={tileKey} emojiSize={30} />

      {isNear && source && !failed ? (
        <Animated.Image
          source={source}
          resizeMode="cover"
          accessible={false}
          // Android's own 300 ms fade would run under ours.
          fadeDuration={0}
          onLoad={fadeIn}
          onError={() => setFailed(true)}
          // Layout-only: fills the box over the tile; opacity is animated.
          style={[StyleSheet.absoluteFill, { opacity }]}
        />
      ) : null}

      {isSoldOut ? (
        <View className="absolute inset-0 bg-scrim items-center justify-center">
          <Text variant="caption" tone="on-ember">
            SOLD OUT
          </Text>
        </View>
      ) : null}
    </View>
  );
};
