/**
 * An amount as the customer reads it: whole rupees without decimals, paise to
 * two places, grouped the Indian way (₹1,25,000). Rounded to the paisa first,
 * so a total like 99.9 × 3 never shows floating-point noise.
 */
export const rupees = (amount: number): string => {
  const paise = Math.round(amount * 100);
  const fractional = paise % 100 !== 0;
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: fractional ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
};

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
