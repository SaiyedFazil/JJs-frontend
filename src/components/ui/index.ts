/**
 * JJ's Kitchen component kit — PDF section 05.
 *
 * Every primitive here is token-only: no hex literal, no magic number. Colors,
 * type, spacing, radius and elevation all resolve from src/global.css, so a
 * change there moves the whole app. Enforced by __tests__/design-tokens.test.ts.
 */
export type { Surface } from './surface';

export { Text } from './Text';
export type { TextProps, TextVariant, TextTone, TextWeight } from './Text';

export { Button } from './Button';
export type { ButtonProps, ButtonVariant, ButtonSize } from './Button';

export { TextField } from './TextField';
export type { TextFieldProps } from './TextField';

export { FloatingLabelField } from './FloatingLabelField';
export type { FloatingLabelFieldProps } from './FloatingLabelField';

export { OtpInput } from './OtpInput';
export type { OtpInputProps } from './OtpInput';

export { VegBadge, RatingBadge, Tag, SpiceBadge } from './Badges';
export { PriceTag, PortionPrice } from './PriceTag';

export { CategoryChip } from './CategoryChip';

export { Segmented } from './Segmented';
export type { SegmentedOption } from './Segmented';

export { QuantityStepper } from './QuantityStepper';
export type { StepperVariant, StepperSize } from './QuantityStepper';

export { FoodCard } from './FoodCard';
export type { FoodCardProps, FoodItem } from './FoodCard';

export { TopAppBar, LocationBar } from './AppBar';

export { EmptyState, ErrorState, SkeletonCard, SkeletonRail } from './States';
export { OrderTimeline } from './OrderTimeline';
export type { TimelineStep } from './OrderTimeline';

export {
  LinearFill,
  ScrimFill,
  RadialGlow,
  GlassSheen,
  useToken,
  useClassColor,
} from './Gradient';

export { Icon } from './Icon';

export { FormScreen } from './FormScreen';
export type { FormScreenProps } from './FormScreen';

export { ImageTile, CATEGORY_TINT, CATEGORY_EMOJI } from './ImageTile';
export type { ImageTileProps } from './ImageTile';

export { DishCard } from './DishCard';
export type { DishCardProps } from './DishCard';

export { CategoryTile } from './CategoryTile';
export { VegSwitch } from './VegSwitch';
export { SearchButton } from './SearchButton';

export { Toast } from './Toast';
