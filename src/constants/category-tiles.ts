/**
 * Which cuisine tile (ImageTile's tint and glyph key) a real category gets
 * while its dish photos load, or when a dish has none. The API names
 * categories but doesn't style them, so this matches the restaurant's own
 * category names; a category added later falls back to the neutral tile.
 */
const TILE_BY_NAME: Record<string, string> = {
  'chicken tandoor': 'chicken-tandoor',
  'mutton tandoor': 'mutton-tandoor',
  'sea food': 'seafood',
  "jj's tawa junction": 'tawa',
  'main course · chicken': 'chicken-main',
  'main course · mutton': 'mutton-main',
  'special sizzlers': 'sizzlers',
  'veg main course': 'veg-main',
  'non-veg chinese': 'nonveg-chinese',
  'veg chinese': 'veg-chinese',
  soups: 'soups',
  'salad & papad': 'salad',
  'roti / bread': 'bread',
  beverages: 'beverages',
  desserts: 'desserts',
};

const normalise = (name: string) =>
  name.trim().toLowerCase().replace(/\s+/g, ' ');

/** ImageTile's key for a category name, or '' for the neutral tile. */
export const tileKeyFor = (categoryName: string): string =>
  TILE_BY_NAME[normalise(categoryName)] ?? '';
