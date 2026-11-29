# Menu tab on the real API: design

**Date:** 2026-11-29 · **Plane:** JJSKI-50 · **Backend contract:** `docs/backend-requests/2026-11-26-menu-and-categories-api.md` (shipped on backend `stage`, live on Render)

## Intent

The Menu tab stops reading the sample menu (`src/data/menu.ts`) and shows the restaurant's real categories and dishes from the backend. Customers should see the whole menu at once, scroll it smoothly, and never wait on a photo to see a dish. This is the first catalogue screen on the API. Cart and Favourites move to their own APIs in the next steps.

## Goals

- The Menu shows every dish the API returns, grouped under its category in the API's order, and uses every field both endpoints send.
- The Menu opens instantly from a copy saved on the phone, then refreshes in the background.
- Photos load lazily: each one starts loading only as its row comes near the screen, as a small resized copy.
- Loading, error, offline and empty states all look finished.
- Tapping a real dish opens a working dish page.

## Non-goals (later steps, already on Plane)

- Cart API and Favourites API (next steps). Add still puts dishes in the cart on the phone (`cart.store`), and hearts still live in `favourites.store`.
- The full dish-page work (JJSKI-51) and Home on real dishes (JJSKI-52). Home keeps the sample menu and keeps opening sample dishes.
- Showing favourites from the server: `is_favourite` is mapped now but only read in the Favourites API step.

## Anti-goals

- No rating of any kind: not on rows, not as a sort, not the restaurant's ★ 4.8 in the header.
- No Half/Full portions (the restaurant has none).
- No pagination, no request per category, no request per keystroke.
- No dish silently missing: a dish whose category is absent from the categories list still appears.

## Constraints

- The project rules in `CLAUDE.md`:
  - **Folders:** `__tests__/src-structure.test.ts`; only `lib/api/` talks to `api-client`; `lib/` imports no UI, stores or hooks.
  - **Styling:** tokens only (`global.css`), no hex outside it, Uniwind classes; `StyleSheet` only for runtime layout.
  - **Dependencies:** exact versions. This design needs **no new dependency**.
- Android is the only platform run today.
- The live data on 2026-11-29 is 1 category and 1 dish (Afghani Chicken), which is out of stock. The UI must look right with 1 dish and with 150.

## Approaches considered (photo lazy-loading)

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | Keep the current `ScrollView` list (sticky category rail, section jump, scroll-spy all unchanged). Each row's photo mounts only when the row comes within about one screen of the viewport, then stays loaded. | All ~150 text rows are rendered (the sample menu already rendered 125 smoothly). No new library; the tested scroll-spy and jump code is kept. |
| 2 | A virtualized list (FlashList): rows exist only near the screen. | Best for many hundreds of dishes, but it means rebuilding the sticky rail, jump and scroll-spy, and adding a dependency to vet. Unnecessary for ~150 dishes. |

The user chose **1** on 2026-11-29.

## Design

### The two API calls (and nothing else)

| When | Calls |
|---|---|
| Menu opens with no copy saved, or the saved copy is older than 30 s (the app's default `staleTime`) | `GET /user/category/get-all-categories` and `GET /user/products`, **in parallel** |
| Pull-to-refresh on the Menu | the same two calls |
| The app returns to the foreground and the menu is stale (the existing `focusManager` wiring) | the same two calls |
| Search, Pure Veg, price sort, section jumps, opening a dish | **no call**: all on the phone, over the loaded menu |

- **Categories** is public. **Products** carries the login token; `api-client` already renews an expired token and retries once.
- Failed calls follow `shouldRetryQuery`: two retries for a dropped connection or a 5xx, none for a 4xx.
- Photos come straight from Cloudinary URLs, not from our API.

### Data layer

- **`src/lib/api/endpoints.ts`:** add `MENU.CATEGORIES` and `MENU.PRODUCTS` (replacing the commented placeholders).
- **`src/types/api.types.ts`:** the wire shapes, in the existing `ProfileApiResponse<T>` envelope:
  - `CategoryPayload { id, name, image }`;
  - `ProductPayload { id, name, description, selling_price, mrp, is_veg, min_order_qty, max_order_qty, image, category: { id, name }, available_stock, is_bestseller?, is_favourite? }`. The last two are optional (see "Coming fields").
- **`src/types/menu.types.ts`:** new app types, beside the sample `MenuItem` (still used by Home):
  - `DishCategory { id: string; name: string; image: string | null }`
  - `Dish { id: string; name; description; price; mrp; isVeg; minQty; maxQty; image: string | null; categoryId: string; categoryName; isAvailable; isBestseller; isFavourite }`
- **Ids are strings in the app** (`"6"`, `"30"`): the server's numbers converted in `menu-api.ts`.
  - Cart lines, the `ProductDetail` param, the favourites store and the scroll-spy all key dishes and sections by string already.
  - Real ids can't collide with the sample menu's slugs (`"tandoori-chicken"`).
  - The Cart API step converts back with `Number()` at its own boundary.
- **`src/lib/api/menu/menu-api.ts`** (`menuApi.categories()`, `menuApi.products()`): the wire format stops here.
  - Prices go through `Number()`, so a string from Postgres `DECIMAL` still works.
  - `image` is kept only when it is an `https://` URL, else `null`.
  - `description` is trimmed.
  - `isAvailable` reads `available_stock` (a boolean in this endpoint). If the backend renames it to `is_available`, this is the one line to change.
  - Quantity limits fall back to 1 and 10 if missing or invalid, and `maxQty` is never below `minQty`.
- **Query** (`src/lib/menu-query.ts`, plain functions like `address-mutations.ts`; hook `useMenu` in `src/hooks/use-menu.ts`):
  - One key `['menu']` whose `queryFn` runs both calls in parallel and returns `{ categories, dishes }`.
  - It writes a copy to MMKV (`StorageKeys.MENU`) after every success. `initialData` reads that copy, with `initialDataUpdatedAt: 0`, so the Menu paints at once and still refetches.
  - The copy is **cleared on logout** (`clearAuthData`), and a fetch that lands after a sign-out doesn't write it (the `sessionEpoch` guard addresses use). The products response becomes personal once it carries `is_favourite`, so the next person on the phone must never see the previous customer's favourites.
  - The copy is versioned (`menu_v1`), so a shape change never reads an old copy.
- **`src/lib/cloudinary.ts`:** `resizedImage(url, widthPx, heightPx)`.
  - For a `res.cloudinary.com/…/image/upload/…` URL, it inserts `c_fill,g_auto,w_<w>,h_<h>,f_auto,q_auto` after `/upload/`.
  - Any other URL is returned unchanged.
  - Pixel sizes come from the box's size times `PixelRatio`.

### Coming fields: `is_bestseller` and `is_favourite`

The backend will add both to `GET /user/products` later (the user confirmed this on 2026-11-29). The app is built for them now, so no screen changes when they arrive:

- `menu-api.ts` maps them to `isBestseller` and `isFavourite`, as `false` when absent. Confirm the exact key spelling when they ship; the backend's routes say "favorite", so the key may be `is_favorite`. Either way it is a one-line change in the mapper.
- **`isBestseller`:**
  - It shows the BESTSELLER tag on the row.
  - The "Bestseller" sort chip appears only when at least one dish is a bestseller, so today the chip is hidden. That sort puts bestsellers first within each section, and stays stable otherwise.
- **`isFavourite`:** it is mapped and stored, but nothing reads it in this step. The heart, and the Favourites tab, move to the server's data in the Favourites API step. That's why the saved copy is cleared on logout.

### Building the menu (pure, tested)

`src/components/pages/menu/hooks/use-menu-catalog.ts` is rewritten over `Dish`:

- **Sections:** one per category, in the categories call's order, each holding its dishes in the products call's order.
  - A dish whose category is missing from the categories list gets a section from its own `category`, appended at the end.
  - A section that Pure Veg empties is dropped, so its tab disappears with it.
- **Search:** name or description, case-insensitive, trimmed. The results are one flat list. An empty query means "not searching".
- **Sort:** "Price: Low to High", and "Bestseller" once the data carries the flag. Both are stable within each section (and over search results).
- **Dish count:** every dish shown after Pure Veg. It feeds the floating "Menu · N dishes" pill.

### What the screen shows

- **Header** (`MenuTopBar`): back, title, delivery line, search. The ★ rating pill is removed.
- **Filter bar** (`FilterBar`): Pure Veg, "Bestseller" (only while at least one dish is a bestseller) and "Price: Low to High". The Rating sort is removed.
- **Category rail, section headers, floating pill, "Jump to a section" sheet:** they behave as today, fed by real sections.
  - The sheet's icon for each category is the category's photo when the API has one, otherwise the cuisine tile.
  - Section headers show the dish count.
- **Dish row** (`MenuRow`), top to bottom:
  - Veg mark, and the BESTSELLER tag when `isBestseller`.
  - Name (2 lines).
  - Price, with the MRP struck through and "N% OFF" when `mrp > price`. The percentage is rounded down, so it never overstates the saving.
  - Description (2 lines).
  - Photo on the right.
  - The Add stepper overlapping the photo.
- **Sold out** (`isAvailable` false): the name and price are greyed, a "SOLD OUT" veil covers the photo, and there is no stepper. The row stays in its place and still opens the dish page.
- **Quantity limits:** the first Add puts in `minQty`, and + stops at `maxQty`. When the stepper reaches its cap, a toast says "You can order up to N". Going below `minQty` removes the line.
- **Photo** (`LazyDishPhoto`, menu-only):
  - It shows the cuisine tile until the row is near the viewport. The tile's tint and glyph are matched by category name through `src/constants/category-tiles.ts` (the 15 known category names → `ImageTile`'s keys); an unknown name gets the neutral tile.
  - Then it loads the resized photo over the tile and fades it in.
  - If the photo fails, the tile stays.
  - A dish with no photo is the tile alone.
- **Lazy trigger:** `MenuScreen` publishes its scroll position and viewport height to a tiny external store (no React state, so scrolling never re-renders the list).
  - Each photo knows its row's position in the scroll content: its own `onLayout` y plus the offsets the screen already measures for the body and its section (the results container while searching).
  - Each photo subscribes with a selector. A row re-renders only when its "near" flag flips to true, which happens once.
  - "Near" means within one viewport height above or below the visible area.
  - Search results use the same mechanism.
- **States:**
  - **First load, no saved copy:** skeleton rows under the header and filters.
  - **Error, no saved copy:** `ErrorState` with "Couldn't load the menu" and Retry.
  - **Error, with a saved copy:** keep showing the saved menu. A background refresh failure is silent; a pull-to-refresh failure shows a toast.
  - **Empty** (the API answered with no dishes): `EmptyState`, "The menu is being updated. Please check back soon."
  - **Pull-to-refresh:** `RefreshControl`, coloured with `useCSSVariable('--color-ember')`.

### The dish page for real dishes (minimal)

- `ProductDetail` receives `dishId` as a string, as today.
  - If the string is a real dish id found in the loaded menu, the page shows that dish.
  - Otherwise it falls back to the sample menu (`byId`), as now, so Home's dishes keep working.
- The page reads the same `['menu']` query: no extra API call.
- **How a real dish gets onto the page:** an adapter `dishToPage(dish)` turns it into what the page already renders.
  - A `MenuItem` with `soldOut` set from `isAvailable`, and the tile key from the category name.
  - A `DishDetail` with no extras: no rating, reviews, spice, add-ons, notes or pairings, and the photo as the only gallery frame.
  - The MRP and quantity limits, which the page takes as new optional props.
- **A real dish shows:** photo (resized to the screen width), name, veg mark, price with MRP and "% OFF", description, sold out, and quantity within `minQty`/`maxQty`.
- **It hides:** ratings and reviews, Half/Full, spice level, add-ons, cooking notes and pairings, because the API carries none of them and the order API has nowhere to send them.
- Sample dishes from Home render exactly as today until JJSKI-51/52.

### Cart and Favourites in this step

- **Add from the Menu:** the line is `{ id: String(dish.id), name, price }` in `cart.store`, as today. The Cart screen shows a real dish with its name and price; its tile and veg mark come with the Cart API step.
- **Favourites:** the tab keeps its sample dishes and looks exactly as today. Before `MenuRow` is rewritten for `Dish`, Favourites gets its own copy of today's row (`favourites/components/FavouriteRow.tsx`, still on `MenuItem`, minus the rating and Half/Full lines). The Favourites API step merges the two rows back together.

### Tests

- **`menu-api`:** wire → app mapping (string prices, non-https image → null, missing limits, `maxQty ≥ minQty`, availability, `is_bestseller` / `is_favourite` present and absent), with `api-client` mocked as the existing API tests do.
- **Logout:** the saved menu copy is removed by `clearAuthData`.
- **`menu-catalog`:** rewritten for `Dish`:
  - API order kept;
  - orphan dish appended;
  - Pure Veg drops empty sections;
  - search on name and description;
  - stable price sort;
  - the count.
- **`menu-query`:** a copy is saved after a fetch, and `initialData` reads it.
- **`cloudinary`:** a Cloudinary URL is resized; any other URL is unchanged.
- **Lazy trigger:** the pure "is near" function (above, inside and below the window, and the edges).
- **Discount:** the "% OFF" maths (rounded down, none when `mrp ≤ price`).
- `npm test` (including `src-structure`, the hex and token checks) and `npm run lint` pass.
- Verified on the phone with `npm run android`.

### Left to the builder

- Exact skeleton row count, and the toast wording beyond what is written here.
- How `LazyDishPhoto` fades in (the existing reanimated `FadeIn` or an opacity transition).
- Whether `menu-query.ts` lives beside `address-mutations.ts` (as planned) or under `lib/api/menu/` if the structure test prefers it.

## Plane

JJSKI-50 moves to In Progress when building starts and to Done once it has been checked on the phone.
