import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Skeleton } from 'heroui-native';
import { GUTTER } from './SignatureHero';

/** The overlay shapes: Skeleton's own grey, laid over the shimmering panel. */
const SHAPE = 'bg-muted/30';

/**
 * The loading placeholder for SignatureHero, drawn to its exact outline: the
 * same `pt-md` wrapper, a `h-56` panel at the real slide width, and the same
 * dots row, so swapping in the real carousel moves nothing.
 *
 * The panel is a grey Skeleton, like the rail skeletons below it. The overlay
 * shapes are static views of the same translucent grey on top, so they read
 * darker and the panel's shimmer passes through them. A second Skeleton
 * inside the first would hide the inner shapes. Each text placeholder sits in
 * a box of that text's line height (`h-4.5` fine, `h-7.5` h2, `h-5.5` body)
 * so the shapes line up with the real overlays.
 */
export const SignatureHeroSkeleton = ({ count }: { count: number }) => {
  const { width: screenWidth } = useWindowDimensions();
  const slideWidth = screenWidth - GUTTER * 2;

  if (count === 0) return null;

  return (
    <View
      className="pt-md"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading signature dishes"
      accessibilityState={{ busy: true }}
    >
      {/* The container above carries the label; everything inside is
          decoration. Android's "no-hide-descendants" also hides the view it
          is set on, so it goes on this inner wrapper, not the labelled one. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* px-md is the GUTTER inset the real pager and single panel use. */}
        <View className="px-md">
          {/* Layout-only: the panel must be exactly the viewport's usable
              width, which is a runtime value Tailwind cannot express. */}
          <View
            style={{ width: slideWidth }}
            className="relative h-56 rounded-xl overflow-hidden"
          >
            <Skeleton className="absolute inset-0 rounded-xl" />

            {/* "Signature" badge and "★ 4.8" rating chip: caption line (16)
                plus py-xs. Widths measured on device (99dp and 55dp). */}
            <View className="absolute top-md left-md flex-row gap-xs">
              <View className={`h-6 w-25 rounded-sm ${SHAPE}`} />
              <View className={`h-6 w-14 rounded-sm ${SHAPE}`} />
            </View>

            <View className="absolute left-md right-md bottom-md flex-row items-end justify-between gap-md">
              <View className="flex-1">
                {/* Veg badge + "Smoky · Charcoal-grilled" (fine), mb-xs. */}
                <View className="h-4.5 justify-center mb-xs">
                  <View className={`h-3 w-40 rounded-sm ${SHAPE}`} />
                </View>
                {/* Dish name (h2). */}
                <View className="h-7.5 justify-center">
                  <View className={`h-6 w-4/5 rounded-sm ${SHAPE}`} />
                </View>
                {/* Price row (body), mt-xs. */}
                <View className="h-5.5 justify-center mt-xs">
                  <View className={`h-4 w-24 rounded-sm ${SHAPE}`} />
                </View>
              </View>

              {/* The Add button: "ADD +" plus px-md, 77dp on device. */}
              <View className={`h-11 w-19 rounded-md ${SHAPE}`} />
            </View>
          </View>
        </View>

        {/* A lone signature has no pager, so no dots — as in the real one. */}
        {count > 1 ? (
          <View className="flex-row items-center justify-center gap-xs pt-sm">
            {Array.from({ length: count }).map((_, i) => (
              <View
                key={i}
                className={`h-1.5 rounded-full ${SHAPE} ${
                  i === 0 ? 'w-4' : 'w-1.5'
                }`}
              />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
};
