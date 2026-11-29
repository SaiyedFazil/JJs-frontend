/**
 * The saving on the MRP as a whole percent, rounded down so it never
 * overstates the discount. 0 when the dish sells at its MRP.
 *
 * Rounded to 6 places before flooring: (100 − 71) / 100 × 100 is
 * 28.999999999999996 in floating point, which would floor to 28.
 */
export const discountPercent = (price: number, mrp: number): number =>
  mrp > price
    ? Math.floor(Number((((mrp - price) / mrp) * 100).toFixed(6)))
    : 0;
