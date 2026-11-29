/** How many of a dish one order takes: from `min` to `max`, inclusive. */
export interface QtyLimits {
  min: number;
  max: number;
}

/**
 * The quantity after one Add or +. The first Add puts in the minimum (a
 * dish sold in threes starts at three); null means the line is at its cap
 * and the tap is refused.
 */
export const quantityAfterAdd = (
  current: number,
  limits: QtyLimits,
): number | null => {
  if (current <= 0) return limits.min;
  return current >= limits.max ? null : current + 1;
};

/** The quantity after one −. 0 means remove the line: it can't go below the minimum. */
export const quantityAfterRemove = (
  current: number,
  limits: QtyLimits,
): number => (current - 1 < limits.min ? 0 : current - 1);
