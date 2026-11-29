import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from 'react';

/**
 * Whether a row spanning [top, top + height] in the scroll content is within
 * one viewport height of what is visible — above or below. Never near before
 * the viewport has been measured.
 */
export const isNear = (
  top: number,
  height: number,
  scrollY: number,
  viewportHeight: number,
): boolean => {
  if (viewportHeight <= 0) return false;
  const from = scrollY - viewportHeight;
  const to = scrollY + 2 * viewportHeight;
  return top + height >= from && top <= to;
};

/**
 * Decides when each dish's photo mounts on the menu: once its row comes near
 * the screen, and from then on for good.
 *
 * The screen publishes its scroll position and the top of each group of rows
 * (a section's rows, or the search results); each row publishes its offset
 * inside its group. Group tops are kept separately because a filter that
 * empties the sections above moves a whole group without its rows reporting
 * a new layout.
 *
 * An external store rather than React state: scrolling never re-renders the
 * list. A row re-renders once, when its photo first loads.
 */
export interface PhotoWindow {
  setViewport(scrollY: number, height: number): void;
  /** `top`: the group's rows container, as a y in the scroll content. */
  setGroupTop(groupId: string, top: number): void;
  /** `y`: the row's offset inside its group's rows container. */
  setRow(dishId: string, groupId: string, y: number, height: number): void;
  /** The row left the screen tree; a photo already loaded stays loaded. */
  removeRow(dishId: string): void;
  isLoaded(dishId: string): boolean;
  subscribe(listener: () => void): () => void;
}

export const createPhotoWindow = (): PhotoWindow => {
  let scrollY = 0;
  let viewportHeight = 0;
  const groupTops = new Map<string, number>();
  const rows = new Map<
    string,
    { groupId: string; y: number; height: number }
  >();
  const loaded = new Set<string>();
  const listeners = new Set<() => void>();

  /** About 150 rows: a full pass is cheaper than any index. */
  const recompute = () => {
    let grew = false;
    rows.forEach((row, dishId) => {
      if (loaded.has(dishId)) return;
      const groupTop = groupTops.get(row.groupId);
      if (groupTop == null) return;
      if (isNear(groupTop + row.y, row.height, scrollY, viewportHeight)) {
        loaded.add(dishId);
        grew = true;
      }
    });
    if (grew) listeners.forEach(listener => listener());
  };

  return {
    setViewport(nextScrollY, height) {
      scrollY = nextScrollY;
      viewportHeight = height;
      recompute();
    },
    setGroupTop(groupId, top) {
      groupTops.set(groupId, top);
      recompute();
    },
    setRow(dishId, groupId, y, height) {
      rows.set(dishId, { groupId, y, height });
      recompute();
    },
    removeRow(dishId) {
      rows.delete(dishId);
    },
    isLoaded: dishId => loaded.has(dishId),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

/** The menu's photo window. Outside one (no provider), photos load at once. */
export const PhotoWindowContext = createContext<PhotoWindow | null>(null);

const NO_SUBSCRIPTION = () => () => {};

/** Whether this dish's photo should be mounted. Re-renders once, when it flips to true. */
export const usePhotoLoaded = (dishId: string): boolean => {
  const window = useContext(PhotoWindowContext);
  const getSnapshot = useCallback(
    () => (window ? window.isLoaded(dishId) : true),
    [window, dishId],
  );
  return useSyncExternalStore(
    window ? window.subscribe : NO_SUBSCRIPTION,
    getSnapshot,
  );
};
