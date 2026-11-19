import React, { forwardRef, useEffect, useState } from 'react';
import {
  StyleSheet,
  TextInput as RNTextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import Animated, {
  FadeIn,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Lock } from 'lucide-react-native';
import { Icon } from './Icon';
import { Text, type TextTone } from './Text';

/** The field's height (h-14), and how far the label rises to sit on its top border. */
const FIELD_HEIGHT = 56;
const LABEL_RISE = FIELD_HEIGHT / 2;
/** The raised label's size against the resting one: 15px → 12px. */
const LABEL_SCALE = 0.8;
/** The label's own side padding: the gap it cuts in the border. */
const LABEL_PAD = 4;
/** The field's inner padding (px-md), less the label's own. */
const LABEL_LEFT = 16 - LABEL_PAD;

export interface FloatingLabelFieldProps extends Pick<
  TextInputProps,
  | 'keyboardType'
  | 'autoCapitalize'
  | 'autoCorrect'
  | 'maxLength'
  | 'returnKeyType'
> {
  /** Rests inside the empty field; rises onto its top border on focus or once filled. */
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  /** Static leading text, e.g. the "+91" dial code; shown once the label has risen. */
  prefix?: string;
  /** Shown but not typed in: a lock replaces the cursor, and this says why. */
  readOnlyHint?: string;
  className?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}

/**
 * An outlined field whose label is its placeholder: it rests inside the empty
 * field and rises onto the top border, smaller, on focus or once there is a
 * value, where the border breaks around it. Ember while focused, chili on an
 * error. With `readOnlyHint` it shows a value the customer can't change, with
 * a lock. It sits on the canvas: the notch matches the canvas above the line.
 */
export const FloatingLabelField = forwardRef<
  TextInputInstance,
  FloatingLabelFieldProps
>(
  (
    {
      label,
      value,
      onChangeText,
      error,
      prefix,
      readOnlyHint,
      className = '',
      onFocus,
      onBlur,
      ...inputProps
    },
    ref,
  ) => {
    const [isFocused, setIsFocused] = useState(false);
    const isReadOnly = readOnlyHint !== undefined;
    const isRaised = isFocused || value !== '' || isReadOnly;

    const progress = useSharedValue(isRaised ? 1 : 0);
    useEffect(() => {
      progress.value = withTiming(isRaised ? 1 : 0, { duration: 160 });
    }, [isRaised, progress]);

    const labelMotion = useAnimatedStyle(() => ({
      transform: [
        { translateY: interpolate(progress.value, [0, 1], [0, -LABEL_RISE]) },
        { scale: interpolate(progress.value, [0, 1], [1, LABEL_SCALE]) },
      ],
    }));
    // The canvas half of the notch only shows once the label is on the border:
    // resting inside the field, the label stands on the field's own white.
    const notchAbove = useAnimatedStyle(() => ({ opacity: progress.value }));

    const border = error
      ? 'border-chili'
      : isFocused
        ? 'border-ember'
        : 'border-hairline';
    const labelTone: TextTone = error
      ? 'chili'
      : isFocused
        ? 'ember'
        : isRaised
          ? 'label'
          : 'muted';

    return (
      <View className={`mb-md ${className}`.trim()}>
        <View
          className={`h-14 flex-row items-center rounded-lg border bg-surface px-md ${border}`}
        >
          {prefix && isRaised ? (
            <Text variant="item" tone="ink" className="mr-sm">
              {prefix}
            </Text>
          ) : null}
          <RNTextInput
            ref={ref}
            value={value}
            onChangeText={onChangeText}
            editable={!isReadOnly}
            accessibilityLabel={label}
            accessibilityHint={readOnlyHint}
            accessibilityState={{ disabled: isReadOnly }}
            className={`flex-1 font-jakarta-600 text-item p-0 ${
              isReadOnly ? 'text-ink-soft' : 'text-ink'
            }`}
            cursorColorClassName="text-ember"
            selectionColorClassName="text-ember"
            onFocus={() => {
              setIsFocused(true);
              onFocus?.();
            }}
            onBlur={() => {
              setIsFocused(false);
              onBlur?.();
            }}
            {...inputProps}
          />
          {isReadOnly ? (
            <Icon
              icon={Lock}
              className="text-muted"
              size={16}
              strokeWidth={2}
            />
          ) : null}

          {/* Layout-only: the label floats over the field, its rise and
              shrink measured from the field's own height. */}
          <View pointerEvents="none" style={styles.labelTrack}>
            <Animated.View style={[styles.label, labelMotion]}>
              {/* The notch: the canvas above the border line and the field's
                  white below it, so the border breaks cleanly around the label
                  with no patch of either colour showing. */}
              <View style={styles.labelGround}>
                <Animated.View
                  style={[styles.notchAbove, notchAbove]}
                  className="bg-canvas"
                />
                <View style={styles.notchBelow} className="bg-surface" />
                <Text
                  variant="body"
                  tone={labelTone}
                  weight="600"
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </View>
            </Animated.View>
          </View>
        </View>

        {error ? (
          <Animated.View entering={FadeIn.duration(200)}>
            <Text variant="caption" tone="chili" className="mt-sm ml-xs">
              {error}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    );
  },
);

FloatingLabelField.displayName = 'FloatingLabelField';

const styles = StyleSheet.create({
  labelTrack: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: LABEL_LEFT,
    right: LABEL_LEFT,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  label: { transformOrigin: 'left center' },
  labelGround: { paddingHorizontal: LABEL_PAD },
  notchAbove: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '50%',
  },
  notchBelow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '50%',
  },
});
