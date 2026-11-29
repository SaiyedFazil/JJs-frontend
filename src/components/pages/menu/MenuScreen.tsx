import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  RefreshControl,
  ScrollView,
  StatusBar,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCSSVariable } from 'uniwind';
import { Search, UtensilsCrossed } from 'lucide-react-native';
import type { Dish } from '@/types/menu.types';
import type { MainTabNavigationProp } from '@/types/navigation.types';
import {
  EmptyState,
  ErrorState,
  Icon,
  SkeletonCard,
  Text,
  Toast,
} from '@/components/ui';
import { useCartStore } from '@/store/cart.store';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useMenu } from '@/hooks/use-menu';
import { useCurrentAddress } from '@/hooks/use-current-address';
import { useRouteToast } from '@/hooks/use-route-toast';
import { quantityAfterAdd, quantityAfterRemove } from '@/lib/order-quantity';
import { useMenuCatalog, type MenuSort } from './hooks/use-menu-catalog';
import { useScrollSpy } from './hooks/use-scroll-spy';
import {
  PhotoWindowContext,
  createPhotoWindow,
} from './hooks/use-photo-window';
import { MenuTopBar } from './components/MenuTopBar';
import { FilterBar } from './components/FilterBar';
import { CategoryTabs } from './components/CategoryTabs';
import { MenuSectionHeader } from './components/MenuSectionHeader';
import { MenuRow } from './components/MenuRow';
import { MenuPill } from './components/MenuPill';
import { CategorySheet } from './components/CategorySheet';

const TOAST_MS = 1900;

/** Coming back to the tab refetches a menu older than this (the app's staleTime). */
const REFRESH_AFTER_MS = 30_000;

/** Vertical gap between the floating stack and the tab bar's real top edge. */
const FLOATING_GAP = 12;
/**
 * Room for the floating stack above `floatingBottom`: the Menu pill (py-3 +
 * a 17px icon row, ~42), rounded up so the last row clears it with some air.
 */
const FLOATING_STACK_ALLOWANCE = 64;

/**
 * The rail is the ScrollView's third child — top bar, filter bar, rail — and
 * the only sticky one. It is rendered only over a menu of sections, and not
 * while searching; nothing is sticky then.
 */
const STICKY_RAIL = [2];

/** The photo window's group for the search results. */
const SEARCH_GROUP = 'search';

/**
 * The full menu: the real categories and dishes (GET
 * /user/category/get-all-categories and GET /user/products, one cached
 * query) under a sticky category rail that scroll-spies the list, with Pure
 * Veg, sort and in-place search — all on the phone, over the loaded menu.
 *
 * The menu paints at once from the copy saved last time and refreshes in the
 * background, on pull-to-refresh, and on coming back to a stale tab. Photos
 * mount as their rows near the screen (the photo window), so a 150-dish menu
 * downloads only what is being looked at.
 */
export const MenuScreen = () => {
  const navigation = useNavigation<MainTabNavigationProp<'Menu'>>();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const ember = String(useCSSVariable('--color-ember'));

  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [sort, setSort] = useState<MenuSort | null>(null);
  const [isSheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isPulling, setPulling] = useState(false);

  const { data: menu, isError, isFetching, refetch, dataUpdatedAt } = useMenu();
  const { sections, results, dishCount, isSearching, showBestsellerSort } =
    useMenuCatalog({ menu, query, vegOnly, sort });

  const sectionIds = useMemo(() => sections.map(s => s.id), [sections]);
  const {
    scrollRef,
    stuckId,
    activeId,
    railHeight,
    onScroll: onSpyScroll,
    onScrollBeginDrag,
    onRailLayout,
    onBodyLayout: onSpyBodyLayout,
    onSectionLayout: onSpySectionLayout,
    jumpTo,
  } = useScrollSpy(sectionIds);
  const stuck = sections.find(s => s.id === stuckId);

  const cartItems = useCartStore(s => s.items);
  const addItem = useCartStore(s => s.addItem);
  const decrementItem = useCartStore(s => s.decrementItem);
  const removeItem = useCartStore(s => s.removeItem);
  const quantities = useMemo(
    () =>
      Object.fromEntries(cartItems.map(i => [i.id, i.quantity])) as Record<
        string,
        number
      >,
    [cartItems],
  );

  // The top of this screen is charcoal, so its status-bar glyphs go light —
  // only while the tab is focused. Tabs stay mounted, so a <StatusBar>
  // element here would keep overriding the other tabs after the user left.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('light-content');
      return () => StatusBar.setBarStyle('dark-content');
    }, []),
  );

  // Tabs stay mounted, so mounting refetches only once: coming back to the
  // tab refetches a menu that has gone stale since.
  const updatedAt = useRef(dataUpdatedAt);
  updatedAt.current = dataUpdatedAt;
  const isFirstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }
      if (Date.now() - updatedAt.current > REFRESH_AFTER_MS) refetch();
    }, [refetch]),
  );

  const floatingBottom = tabBarHeight + FLOATING_GAP;
  /** Layout-only: the last row must scroll clear of the tab bar and the
   * floating stack above it, both of which depend on the safe-area inset. */
  const contentContainerStyle = useMemo(
    () => ({ paddingBottom: floatingBottom + FLOATING_STACK_ALLOWANCE }),
    [floatingBottom],
  );

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  // The real delivery address; "Delivering to …" arrives back from the list.
  const { current } = useCurrentAddress();
  useRouteToast(showToast);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  // A background refresh that fails keeps the menu on screen silently; one
  // the customer pulled for is answered.
  const handleRefresh = useCallback(() => {
    setPulling(true);
    refetch()
      .then(result => {
        if (result.isError) showToast("Couldn't refresh the menu");
      })
      .finally(() => setPulling(false));
  }, [refetch, showToast]);

  // Quantities come from the store at tap time, so the callbacks stay stable
  // and the memoised rows don't re-render on every cart change.
  const handleAdd = useCallback(
    (dish: Dish) => {
      const inCart = useCartStore.getState().quantityOf(dish.id);
      const next = quantityAfterAdd(inCart, {
        min: dish.minQty,
        max: dish.maxQty,
      });
      if (next === null) {
        showToast(`You can order up to ${dish.maxQty}`);
        return;
      }
      const line = { id: dish.id, name: dish.name, price: dish.price };
      if (inCart === 0) {
        addItem(line, next);
        showToast(`${dish.name} added to cart`);
      } else {
        addItem(line);
      }
    },
    [addItem, showToast],
  );

  const handleRemove = useCallback(
    (dish: Dish) => {
      const inCart = useCartStore.getState().quantityOf(dish.id);
      const next = quantityAfterRemove(inCart, {
        min: dish.minQty,
        max: dish.maxQty,
      });
      if (next === 0) removeItem(dish.id);
      else decrementItem(dish.id);
    },
    [decrementItem, removeItem],
  );

  const handleOpen = useCallback(
    (dish: Dish) => navigation.navigate('ProductDetail', { dishId: dish.id }),
    [navigation],
  );

  const handleSheetSelect = useCallback(
    (id: string) => {
      setSheetOpen(false);
      jumpTo(id);
    },
    [jumpTo],
  );

  // ── Photo window: where each group of rows sits in the scroll content ──
  const [photoWindow] = useState(createPhotoWindow);
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  const bodyY = useRef<number | null>(null);
  const sectionY = useRef<Record<string, number>>({});
  const itemsY = useRef<Record<string, number>>({});
  const searchY = useRef<{ outer?: number; list?: number }>({});

  /** A section's rows container: body + section + rows-container offsets. */
  const pushSectionTop = useCallback(
    (id: string) => {
      const body = bodyY.current;
      const section = sectionY.current[id];
      const items = itemsY.current[id];
      if (body == null || section == null || items == null) return;
      photoWindow.setGroupTop(id, body + section + items);
    },
    [photoWindow],
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      onSpyScroll(e);
      scrollY.current = e.nativeEvent.contentOffset.y;
      photoWindow.setViewport(scrollY.current, viewportHeight.current);
    },
    [onSpyScroll, photoWindow],
  );

  const handleViewportLayout = useCallback(
    (e: LayoutChangeEvent) => {
      viewportHeight.current = e.nativeEvent.layout.height;
      photoWindow.setViewport(scrollY.current, viewportHeight.current);
    },
    [photoWindow],
  );

  const handleBodyLayout = useCallback(
    (e: LayoutChangeEvent) => {
      onSpyBodyLayout(e);
      bodyY.current = e.nativeEvent.layout.y;
      Object.keys(sectionY.current).forEach(pushSectionTop);
    },
    [onSpyBodyLayout, pushSectionTop],
  );

  const handleSectionLayout = (id: string, e: LayoutChangeEvent) => {
    onSpySectionLayout(id, e);
    sectionY.current[id] = e.nativeEvent.layout.y;
    pushSectionTop(id);
  };

  const handleItemsLayout = (id: string, e: LayoutChangeEvent) => {
    itemsY.current[id] = e.nativeEvent.layout.y;
    pushSectionTop(id);
  };

  const pushSearchTop = () => {
    const { outer, list } = searchY.current;
    if (outer != null && list != null) {
      photoWindow.setGroupTop(SEARCH_GROUP, outer + list);
    }
  };

  const renderRow = (dish: Dish, groupId: string) => (
    <MenuRow
      key={dish.id}
      dish={dish}
      groupId={groupId}
      quantity={quantities[dish.id] ?? 0}
      onAdd={handleAdd}
      onRemove={handleRemove}
      onOpen={handleOpen}
    />
  );

  const trimmedQuery = query.trim();
  const hasMenu = menu != null && menu.dishes.length > 0;
  const showsSections = hasMenu && !isSearching && sections.length > 0;

  const renderBody = () => {
    if (!menu) {
      // A Retry shows the skeleton while it runs, not the error it is fixing.
      return isError && !isFetching ? (
        <View className="py-2xl">
          <ErrorState
            title="Couldn't load the menu"
            message="Check your connection and try again."
            onRetry={() => refetch()}
          />
        </View>
      ) : (
        <View className="px-md pt-md" accessibilityLabel="Loading the menu">
          <SkeletonCard count={4} />
        </View>
      );
    }

    if (menu.dishes.length === 0) {
      return (
        <View className="py-2xl">
          <EmptyState
            icon={<EmptyIcon />}
            title="The menu is being updated"
            message="Please check back soon."
          />
        </View>
      );
    }

    if (isSearching) {
      return (
        <View
          className="px-md pt-3.5"
          onLayout={e => {
            searchY.current.outer = e.nativeEvent.layout.y;
            pushSearchTop();
          }}
        >
          {results.length > 0 ? (
            <>
              <Text variant="fine" tone="muted" weight="700" className="mb-3.5">
                {`${results.length} ${
                  results.length === 1 ? 'result' : 'results'
                } for "${trimmedQuery}"`}
              </Text>
              <View
                className="gap-lg"
                onLayout={e => {
                  searchY.current.list = e.nativeEvent.layout.y;
                  pushSearchTop();
                }}
              >
                {results.map(dish => renderRow(dish, SEARCH_GROUP))}
              </View>
            </>
          ) : (
            <View className="py-2xl">
              <EmptyState
                icon={<SearchIcon />}
                title="No dishes found"
                message={`We couldn't find anything for "${trimmedQuery}". ${
                  vegOnly
                    ? 'Try another dish, or turn off Pure Veg.'
                    : 'Try another dish.'
                }`}
              />
            </View>
          )}
        </View>
      );
    }

    if (sections.length === 0) {
      // Only Pure Veg can empty a menu that has dishes.
      return (
        <View className="py-2xl">
          <EmptyState
            icon={<EmptyIcon />}
            title="No veg dishes right now"
            message="Turn off Pure Veg to see the whole menu."
            actionLabel="Show everything"
            onAction={() => setVegOnly(false)}
          />
        </View>
      );
    }

    return (
      <View onLayout={handleBodyLayout}>
        {sections.map(section => (
          <View
            key={section.id}
            onLayout={e => handleSectionLayout(section.id, e)}
            className="pb-md"
          >
            <MenuSectionHeader
              name={section.name}
              count={section.items.length}
            />
            <View
              className="px-md gap-lg"
              onLayout={e => handleItemsLayout(section.id, e)}
            >
              {section.items.map(dish => renderRow(dish, section.id))}
            </View>
          </View>
        ))}

        <View className="items-center px-xl pt-sm pb-lg">
          <Text variant="body" tone="footnote" weight="700">
            JJ's Kitchen · Dine in & Catering
          </Text>
          <Text variant="fine" tone="footnote" className="text-center mt-1.5">
            FSSAI licensed · Prices incl. of taxes shown at checkout
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View className="flex-1 bg-canvas">
      {/* The status bar gets a charcoal strip of its own and the list starts
          below it, so the sticky rail pins under the strip rather than
          under the clock. */}
      <View style={{ height: insets.top }} className="bg-hero" />

      <View className="flex-1">
        <PhotoWindowContext.Provider value={photoWindow}>
          <ScrollView
            ref={scrollRef}
            stickyHeaderIndices={showsSections ? STICKY_RAIL : undefined}
            onLayout={handleViewportLayout}
            onScroll={handleScroll}
            onScrollBeginDrag={onScrollBeginDrag}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={contentContainerStyle}
            refreshControl={
              <RefreshControl
                refreshing={isPulling}
                onRefresh={handleRefresh}
                colors={[ember]}
                tintColor={ember}
              />
            }
          >
            <MenuTopBar
              current={current}
              onPressAddress={() =>
                navigation.navigate('Addresses', { from: 'menu' })
              }
              query={query}
              onChangeQuery={setQuery}
              onBack={() => navigation.navigate('Home')}
            />

            <FilterBar
              vegOnly={vegOnly}
              onVegChange={setVegOnly}
              sort={sort}
              onSortChange={setSort}
              showBestsellerSort={showBestsellerSort}
            />

            {showsSections ? (
              <CategoryTabs
                sections={sections}
                activeId={activeId}
                onSelect={jumpTo}
                onLayout={onRailLayout}
              />
            ) : null}

            {renderBody()}
          </ScrollView>
        </PhotoWindowContext.Provider>

        {/* The stuck section's header, held under the rail. A ScrollView can
            only keep one sticky child up at a time, and that slot is the
            rail's; this copy takes over from the in-list header at the moment
            the two coincide, so the hand-off is invisible. Touches fall
            through to the list beneath. */}
        {showsSections && stuck ? (
          <View
            pointerEvents="none"
            style={{ top: railHeight }}
            className="absolute left-0 right-0"
          >
            <MenuSectionHeader name={stuck.name} count={stuck.items.length} />
          </View>
        ) : null}
      </View>

      {/* Floating above the scroll view, clear of the tab bar's full
          footprint (useTabBarHeight). */}
      <View
        style={{ bottom: floatingBottom }}
        className="absolute left-md right-md gap-sm"
        pointerEvents="box-none"
      >
        {toast ? <Toast message={toast} /> : null}
        {showsSections && !isSheetOpen ? (
          <MenuPill dishCount={dishCount} onPress={() => setSheetOpen(true)} />
        ) : null}
      </View>

      {isSheetOpen ? (
        <CategorySheet
          sections={sections}
          activeId={activeId}
          onSelect={handleSheetSelect}
          onClose={() => setSheetOpen(false)}
        />
      ) : null}
    </View>
  );
};

/** The round sunken badge the menu's empty states lead with. */
const StateBadge = ({ children }: { children: React.ReactNode }) => (
  <View className="w-18 h-18 rounded-pill bg-sunken items-center justify-center">
    {children}
  </View>
);

const SearchIcon = () => (
  <StateBadge>
    <Icon icon={Search} className="text-chevron" size={34} strokeWidth={1.7} />
  </StateBadge>
);

const EmptyIcon = () => (
  <StateBadge>
    <Icon
      icon={UtensilsCrossed}
      className="text-chevron"
      size={32}
      strokeWidth={1.7}
    />
  </StateBadge>
);
