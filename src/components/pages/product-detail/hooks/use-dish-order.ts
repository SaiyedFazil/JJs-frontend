import { useState } from 'react';
import type {
  DishDetail,
  MenuItem,
  PortionSize,
  SpiceLevel,
} from '@/types/menu.types';
import { priceOf } from '@/data/menu';
import { DEFAULT_SPICE } from '@/data/dish-details';
import { useCartStore, type CartLine } from '@/store/cart.store';
import { quantityAfterRemove, type QtyLimits } from '@/lib/order-quantity';

/** The choices that make two orders of one dish two different cart lines. */
export interface DishChoice {
  /** Absent for an unportioned dish. */
  portion?: PortionSize;
  /** Absent when the dish takes no spice level. */
  spice?: SpiceLevel;
  addOnIds: string[];
  notes: string;
}

/**
 * The cart line a configured dish lands on.
 *
 * Ordered exactly as a list's quick ADD orders it — full portion, the house
 * spice, nothing extra — it keeps the bare dish id, so it stacks with an ADD
 * from the menu or home screen instead of appearing as a second line. Any
 * other choice gets a line of its own; the kitchen cooks "no onion" as a
 * different plate.
 */
export const cartLineId = (dishId: string, choice: DishChoice): string => {
  const parts = [
    choice.portion === 'half' ? 'half' : '',
    choice.spice && choice.spice !== DEFAULT_SPICE ? choice.spice : '',
    [...choice.addOnIds].sort().join('+'),
    choice.notes.trim(),
  ];
  return parts.some(Boolean) ? [dishId, ...parts].join('|') : dishId;
};

/**
 * The product detail screen's order: what is being configured, what it costs,
 * and whether that exact configuration is already in the cart.
 *
 * One `quantity` drives both steppers on the screen. Before the dish is added
 * it is a draft; once this configuration is in the cart it IS the cart line's
 * quantity, so the two cannot disagree. Change any choice after adding and
 * the configuration no longer matches the line — the screen offers to add it
 * again rather than silently editing what is already in the cart.
 *
 * Opened from a cart line's Edit (`editLineId`), the page starts on that
 * line's choices, so its stepper edits the line as above. Change a choice
 * then and the order is `isUpdating`: the bar offers to update that line,
 * carrying its quantity across, instead of adding a second one beside it.
 *
 * A real dish brings its quantity `limits`: the draft starts at the minimum,
 * + stops at the maximum (calling `onCap`, so the page can say why), and a
 * cart line stepped below the minimum is removed. A sample dish has none,
 * and keeps the old 1-and-up behaviour.
 */
export const useDishOrder = (
  item: MenuItem,
  detail: DishDetail,
  editLineId?: string,
  limits?: QtyLimits,
  onCap?: () => void,
) => {
  const minQty = limits?.min ?? 1;
  const editLine = useCartStore(s =>
    editLineId ? s.items.find(i => i.id === editLineId) : undefined,
  );
  // The line's choices seed the page once; after that they are the page's.
  const [seed] = useState(() => editLine?.options);

  const [portion, setPortion] = useState<PortionSize>(seed?.portion ?? 'full');
  const [spice, setSpice] = useState<SpiceLevel>(seed?.spice ?? DEFAULT_SPICE);
  const [addOnIds, setAddOnIds] = useState<string[]>(
    () => seed?.addOns.map(a => a.id) ?? [],
  );
  const [notes, setNotes] = useState(seed?.notes ?? '');
  const [draftQuantity, setDraftQuantity] = useState(minQty);
  /** Unset until stepped while updating; the line's own quantity until then. */
  const [updateQuantity, setUpdateQuantity] = useState<number | null>(null);

  const addItem = useCartStore(s => s.addItem);
  const decrementItem = useCartStore(s => s.decrementItem);
  const removeItem = useCartStore(s => s.removeItem);
  const replaceItem = useCartStore(s => s.replaceItem);

  const choice: DishChoice = {
    portion: item.portion ? portion : undefined,
    spice: detail.hasSpiceLevel ? spice : undefined,
    addOnIds,
    notes: detail.takesNotes ? notes : '',
  };
  const lineId = cartLineId(item.id, choice);
  const inCart = useCartStore(s => s.quantityOf(lineId));
  const isInCart = inCart > 0;
  /** The line being edited is still in the cart, and its choices have changed. */
  const isUpdating = editLine != null && editLine.id !== lineId;

  const addOns = detail.addOns.filter(a => addOnIds.includes(a.id));
  /** One plate, add-ons included. */
  const unitPrice =
    priceOf(item, portion) + addOns.reduce((n, a) => n + a.price, 0);
  const quantity = isUpdating
    ? (updateQuantity ?? editLine.quantity)
    : isInCart
      ? inCart
      : draftQuantity;

  const line: CartLine = {
    id: lineId,
    name: item.name,
    price: unitPrice,
    dishId: item.id,
    options: {
      portion: choice.portion,
      spice: choice.spice,
      addOns,
      notes: choice.notes.trim() || undefined,
    },
  };

  const toggleAddOn = (id: string) =>
    setAddOnIds(ids =>
      ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id],
    );

  const atCap = limits != null && quantity >= limits.max;

  const increment = () => {
    if (atCap) onCap?.();
    else if (isUpdating) setUpdateQuantity(quantity + 1);
    else if (isInCart) addItem(line);
    else setDraftQuantity(q => q + 1);
  };

  /**
   * A draft (or an update) stops at the minimum; a cart line at the minimum
   * is removed, as on every list.
   */
  const decrement = () => {
    if (isUpdating) setUpdateQuantity(Math.max(minQty, quantity - 1));
    else if (isInCart) {
      const next = limits ? quantityAfterRemove(inCart, limits) : inCart - 1;
      if (next === 0) removeItem(lineId);
      else decrementItem(lineId);
    } else setDraftQuantity(q => Math.max(minQty, q - 1));
  };

  // Offered only while this configuration isn't in the cart; the draft it
  // adds is already held between the limits.
  const addToCart = () => {
    addItem(line, draftQuantity);
    // So a line later stepped back out of the cart returns to a fresh draft.
    setDraftQuantity(minQty);
  };

  /** Swaps the edited line for this configuration, in its place in the cart. */
  const updateLine = () => {
    if (editLine) replaceItem(editLine.id, line, quantity);
  };

  return {
    portion,
    setPortion,
    spice,
    setSpice,
    addOnIds,
    toggleAddOn,
    notes,
    setNotes,
    unitPrice,
    quantity,
    total: unitPrice * quantity,
    isInCart,
    isUpdating,
    canDecrement: isUpdating
      ? quantity > minQty
      : isInCart || quantity > minQty,
    increment,
    decrement,
    addToCart,
    updateLine,
  };
};
