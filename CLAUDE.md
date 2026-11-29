# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Start Metro bundler
npm start

# Run on Android device/emulator
npm run android

# Run on iOS simulator
npm run ios

# Lint
npm run lint

# Run tests
npm test
```

## Architecture

This is a **React Native CLI** app (v0.88, TypeScript strict mode) for a food ordering mobile experience.

### Entry Point Chain

```
index.js → App.tsx → AppProviders → RootNavigator (one stack) → AuthNavigator | CompleteProfileScreen | MainNavigator
```

`App.tsx` (repo root) renders `src/components/providers/AppProviders.tsx` — `GestureHandlerRootView` → `KeyboardProvider` → `SafeAreaProvider` → `HeroUINativeProvider` → `QueryProvider` (TanStack Query, inside HeroUI so a failed background change can toast) — around the status bar and `RootNavigator`.

Drawing under the system bars comes from `AppTheme` (`android/app/src/main/res/values/styles.xml`) and `KeyboardProvider`'s three flags, with `edgeToEdgeEnabled=false` in `android/gradle.properties`. `<StatusBar>` sets only `barStyle`: React Native 0.87 removed `translucent` and `backgroundColor`.

### Folder Structure

Modelled on the t-genius user frontend. Spec: `docs/superpowers/specs/2026-09-27-src-structure-design.md`. `__tests__/src-structure.test.ts` enforces it — if it fails, move the file; never loosen the test.

```
src/
├── app/                  # routing layer — navigators only, no UI
├── components/
│   ├── ui/               # design-system kit (token-only primitives)
│   ├── layout/           # app chrome — CustomTabBar
│   ├── providers/        # AppProviders, QueryProvider
│   ├── custom/           # shared composites — PlaceholderScreen, QuantityControl, UndoBanner, ConfirmDialog, PillButton, Avatar
│   └── pages/<feature>/  # screens: <Name>Screen.tsx, components/, hooks/, <sub-page>/
├── lib/
│   ├── api/              # api-client.ts, session.ts, api-error.ts, endpoints.ts, <domain>/<domain>-api.ts
│   ├── query-client.ts   # the TanStack QueryClient
│   ├── storage.ts        # MMKV
│   ├── validation.ts
│   └── address-*.ts …    # pure address logic: format, validation, form state, cache mutations
├── hooks/                # shared hooks — use-*.ts
├── store/                # Zustand — *.store.ts
├── types/                # *.types.ts, including every navigator ParamList
├── constants/            # leaf constants (avatars, layout, map, address-fields)
├── data/                 # mock data + image maps (API seams)
└── assets/
```

Naming: folders kebab-case · components/screens `PascalCase.tsx` · hooks `use-kebab-case.ts` exporting `useCamelCase` · API modules `<domain>-api.ts` exporting `<domain>Api` · types `<domain>.types.ts` · stores `<name>.store.ts`.

Dependency direction (enforced on the resolved path, so `@/…` and `../…` spellings are checked alike): `store/` never imports UI; `lib/` never imports UI, stores or hooks; `types/` and `constants/` are leaves; `components/ui/` imports only `types/` and `constants/`; only `lib/api/` touches `api-client`; only `src/app/` and the root `App.tsx` import navigators. A component used by one page lives in that page's `components/`; used by several, it moves to `components/custom/` (or `ui/` if it is a token-only primitive).

### Navigation

All param lists live in `src/types/navigation.types.ts`; screens never import a navigator file.

Every native stack sets `animation: 'slide_from_right'` — never the platform default. On Android 12 and below, react-native-screens 4.30's default pop (a fade and shrink drawn above the stack) can leave the popped screen's empty container over the screen beneath: a grey veil over Home after going back. The `NavigationContainer` theme's `background` is the `--color-canvas` token, so a screen container is never React Navigation's default grey.

- `src/app/RootNavigator.tsx` — one native stack (`AppStackParamList`) holding exactly one screen: `Auth` (`AuthNavigator`) when signed out, `CompleteProfile` until the profile is complete, otherwise `Main` (`MainNavigator`). **Never swap whole navigators here instead**: every launch renders Auth first (the session rehydrates in an effect), and replacing one root native stack with another left the incoming one laid out but never drawn on Android — a blank grey window. "Complete" is decided in `auth.store`: after OTP, the server's `profileCompleted` flag **or** both names on file; after a relaunch, both names only (whitespace counts as missing). `__tests__/auth-store.test.ts` pins this.
- `AuthNavigator` — native stack: Splash → Login → OtpVerification
- `MainNavigator` — the signed-in native stack: `Tabs` (`MainTabNavigator`), then `ProductDetail` (`{ dishId, lineId? }`) and `Cart` pushed over it, so they cover the tab bar. The tab bar's cart button and the dish page's "In cart · View" open `Cart` (the latter with `{ pop: true }`, so it returns to a cart already beneath it). A cart line's Edit opens `ProductDetail` with its `lineId`: the page starts on that line's choices, and changing one turns the bar into "Update item", which replaces the line in place (`replaceItem`). Tab screens type `useNavigation` with `MainTabNavigationProp<'Home'>` etc. to reach it.
- `MainTabNavigator` — bottom tabs with `CustomTabBar`: Home, Menu, Favourites, Profile (Favourites is a placeholder). Between Menu and Favourites, `CustomTabBar` docks `CartFab` (`src/components/layout/CartTabButton.tsx`): it is not a route, and it is shown only while the cart holds something (`useCartPresence` animates it and its slot in and out). It rises `CART_FAB_OVERHANG` above the pill and opens `Cart`, and it is the only cart summary on the tab screens: there is no sticky cart bar. `useTabBarHeight` includes the overhang, so anything floated above the bar clears the button.
- `ProfileNavigator` — the Profile tab's stack: ProfileMain → EditProfile (tab bar hidden on EditProfile)
- Settings (`src/components/pages/profile/settings/`) and its NotificationSettings sub-page (`profile/settings/notification-settings/`) are `MainNavigator` screens, like MyOrders, so they cover the tab bar. Account deletion confirms with `ConfirmDialog`, then only toasts: there is no endpoint yet.
- Saved addresses are `MainNavigator` screens too: `Addresses` (`{ from, toast? }` — opened from the Home header, the Menu bar, the Cart's Change and Profile's Saved Addresses), `LocationPicker` (`{ start?, focusSearch?, returnTo? }`) and `AddressForm` (`{ addressId?, picked? }`). **Every add starts on `LocationPicker`** (the list's Add, Use current location and search field, and the Cart's add): a full map under a fixed pin, search on its own full-screen page (from the first letter; the backend's autocomplete takes 1–200 characters, biased to the delivery area), and "Confirm & proceed" — which waits for the spot's lookup — opening the form with `{ picked }`. The form has **no map**: its location card's Change pushes the picker over it with `returnTo: 'form'` and the current pin, and that Confirm `popTo`s back with `{ picked }`, merged, so an edit keeps its `addressId` and typed fields survive. Saving an add pops the form and the picker beneath it (`useGoBackWithToast(message, 2)`). The area/street field is the map's and read-only while the lookup supplied a valid one (`isAreaLocked` in `address-form-state.ts`); a spot with no street or area leaves it typeable. The map never pre-fills flat or building; city, state and PIN come from it and stay hidden unless it lacks one. Contact details take the label's default on every label change — off for Home and Office (the customer's own name, avatar and verified number, shown on the card), on for Other — and the switch overrides it until the label changes again; an edit opens on its saved choice. The customer's own number counts as a contact when the server would take it (10 digits, no leading 0); a typed receiver's must be an Indian mobile. The picker and the form share the `address-form-state` reducer; the map, its lookups and search live in `location-picker/`. The list goes back to its `from` with a `toast` (`useReturnToOrigin`, nested for the tab screens). Home, Menu and Cart take an optional `toast` param and show it through `useRouteToast` (`src/hooks/use-route-toast.ts`).

### State Management

Zustand stores in `src/store/`:

- `auth.store.ts` — session: `isAuthenticated`, `user`, tokens, `profileCompleted`; `setAuth()`, `rehydrate()`, `updateUser()`, `logout()`, and `clearSession()` (the device-only sign-out `logout()` ends with; it also clears the query cache). Persists to MMKV through `src/lib/storage.ts`. At load it registers its token handlers with `src/lib/api/session.ts`: the backend's access token lasts **15 minutes** and its refresh token works **once**, so `api-client` renews an expired token with one shared request, retries the original once, and calls `clearSession()` when renewal is refused (a renewal with no response keeps the session). `__tests__/api-client.test.ts` pins this.
- `cart.store.ts` — cart lines, `addItem(line, quantity?)`, `restoreItem()` (the cart's Undo), `replaceItem()` (Edit), `totalItems()`, `totalAmount()`, `quantityOf()`. A dish added as-is is keyed by its dish id; one customised on the product detail screen gets its own line id (`cartLineId()` in `use-dish-order.ts`) and carries `dishId` + `options` (portion, spice, add-ons, notes).
- `checkout.store.ts` — the Cart's choices around its lines: `coupon` and the rider tip. Kept out of the screen so a trip back to the menu doesn't reset them; in memory, like the cart.
- `favourites.store.ts` — hearted dish ids (in memory; the Favourites tab will read it)
- `profile.store.ts` — device-local avatar choice (`src/constants/avatars.ts`)
- `notification-settings.store.ts` — which notification topics are on; device-local in MMKV until there is a preferences endpoint, and reset on logout like the avatar. `LOCKED_TOPICS` (order updates) cannot be turned off. `__tests__/notification-settings-store.test.ts` pins it.

Server state is **TanStack Query v5** (`src/lib/query-client.ts`), not a store. Saved addresses are its first user: one `['addresses']` query (`useAddresses`, `useCurrentAddress` in `src/hooks/`), cached in MMKV and used as `initialData` with `initialDataUpdatedAt: 0`, so the Home header and Cart paint at once and refetch straight away. Make-default and delete are optimistic and roll back on failure (a failure toasts through the `MutationCache`, since their screen has usually closed); create and update wait for the server. The cache transforms and mutation options are plain functions in `src/lib/address-mutations.ts`, tested without rendering (`__tests__/address-mutations.test.ts`).

The menu is its second user: one `['menu']` query (`useMenu` in `src/hooks/`, plain functions in `src/lib/menu-query.ts`) runs `GET /user/category/get-all-categories` and `GET /user/products` in parallel and returns `{ categories, dishes }`. The whole menu comes in one response (no pagination). Its copy in MMKV (`menu_v1`, read as `initialData` with `initialDataUpdatedAt: 0`) is cleared at logout and never written after one (`sessionEpoch`): the products call carries `is_favorite`, so it is personal.

### Styling

Tailwind v4 via **Uniwind** (the React Native Tailwind adapter), with **HeroUI Native** on top. CSS entry point is `src/global.css`, configured in `metro.config.js`.

**`src/global.css` is the single source of truth** for every color, type style, spacing, radius and elevation value in the app. It is the only file permitted to contain a hex literal. Change a token there and it changes everywhere.

Design system: **JJ's Kitchen v1.0 (Charcoal + Ember)**. Spec: `docs/superpowers/specs/2026-09-06-design-system-v1-design.md`.

- Canvas `#FBF7F1` · hero/splash `#14100D` · action `#EC5B13`
- Type: Bricolage Grotesque (≥24px) + Plus Jakarta Sans (≤20px), bundled as static instances in `src/assets/fonts/` and linked via `npm run fonts:link`
- **One palette renders in both light and dark device schemes.** There is no theme store, no `dark:` variant, and no `-dark` token.
- Weight is selected by font family name (`font-jakarta-600`), never `fontWeight` — React Native cannot synthesize weights from a static face.
- `global.css` deliberately overrides HeroUI Native's own CSS variables (`--background`, `--accent`, `--field-*`, …). That is what rethemes all of its components at once, so do not wrap or restyle them individually.

Use the `src/components/ui/` primitives (`Text`, `Button`, `TextField`, `FloatingLabelField` (the address form's outlined field, label rising onto its border), `OtpInput`, `FoodCard`, `CategoryChip`, `QuantityStepper`, …) rather than restyling from scratch. Use Tailwind utility classes via Uniwind; do not use `StyleSheet.create` unless Tailwind cannot express the style (layout-only cases such as absolute positioning from runtime values).

`npm test` fails the build on any hardcoded hex, any `dark:` variant, or any color utility that does not resolve to a token. Its allowlist is empty and must stay empty — if new code needs a color, add a token to `global.css`.

### Path Alias

`@/*` maps to `src/*` (configured in `tsconfig.json` and `babel.config.json` via `module-resolver`).

### Current State

Auth, profile, saved addresses and the Menu tab talk to the real API: `src/lib/api/auth/auth-api.ts` (send/verify/resend OTP, logout), `src/lib/api/user/user-api.ts` (GET/PATCH `/user/profile`), `src/lib/api/address/address-api.ts` (`/user/address`), `src/lib/api/location/location-api.ts` (`/user/location/*`) and `src/lib/api/menu/menu-api.ts` (categories and products), through the Axios instance in `src/lib/api/api-client.ts`. The backend's contract for addresses is `D:\JJs\JJs-Backend\docs\frontend-address-delivery-zone-guide.md`. The planned stack for the rest of the backend integration: TanStack React Query v5 (already in, for addresses), Socket.IO Client (real-time orders).

**Saved addresses are real** (`src/components/pages/addresses/`, spec: `docs/superpowers/specs/2026-11-01-addresses-design.md`, design: `docs/design/Addresses.dc.html`). The current address is the server's default; picking one makes it the default, so it applies everywhere. Only the server decides whether the kitchen delivers somewhere (`is_serviceable`, `distance_km`): an address outside the zone can be saved but never chosen, and the Cart's Proceed to Pay is blocked for it. The form validates every field in the app (`src/lib/address-validation.ts`, limits in `src/constants/address-fields.ts`) with limits at or under the server's. **Maps and location:** `react-native-maps` (Google on Android, Apple Maps on iOS) with `userInterfaceStyle="light"` — Google follows the phone's dark mode otherwise; the app's `GOOGLE_MAPS_API_KEY` is for the Maps SDK only, and every lookup (reverse geocode, autocomplete, place details) goes through the backend's `/user/location/*`, never Google directly. GPS is `@react-native-community/geolocation` with Android's own `PermissionsAndroid` (no permissions library); high accuracy times out indoors, so a timeout retries once at low accuracy. The picker opens at the customer's current address while GPS finds them, or — with none — on the area around the kitchen (`FALLBACK_CENTER`, zoomed out to `AREA_DELTA`, in `src/constants/map.ts`), so no single place looks chosen. While the opening fix is on its way, "Locating you…" veils the map (no pin, no Locate me; "Set it on the map instead" stops waiting), and the fix zooms the map in to street level. Without location permission, or with the phone's location off, the picker opens with the location sheet (`LocationPermissionSheet`, a draggable bottom sheet: drag or flick down, the scrim or back closes it) before anything else. Without a fix the view is only a view: Confirm stays off until the customer moves the map, taps Locate me or picks a search result. The map's padding is equal top and bottom, so Google's logo clears the card without moving the pin's centre. **iOS is not run yet** (Android only for now). Three things are known to need work before it ships: Apple Maps under Fabric reports `isGesture: false` for every drag (react-native-maps), so drags would be ignored; with `skipPermissionRequests`, iOS never leaves "not determined" without `requestAuthorization`, so `locate()` must ask first there; and `ios/` still starts React Native from `AppDelegate`, while apps built with the iOS 27 SDK must use the UIScene lifecycle — port the React Native 0.88 template's `SceneDelegate.swift` and `Info.plist` scene manifest first. Run `pod install` on a Mac before the first iOS build.

**The home screen is mock-only by design, apart from its header.** The header shows the real delivery address (`useCurrentAddress`, the saved-address query); everything else it renders comes from `src/data/menu.ts` (125 dishes) and `src/data/restaurant.ts` (hours, rating, ETA, distance). `HomeScreen`'s loading state is a `setTimeout`, not a request. Nothing in `src/components/pages/home/` makes a request itself.

**The Menu tab is real** (`src/components/pages/menu/`, design: `Menu Screen.dc.html`, spec: `docs/superpowers/specs/2026-11-29-menu-api-design.md`). It reads the `['menu']` query, not `src/data/menu.ts`.

- **The wire format stops in `menu-api.ts`.** It maps to `Dish` / `DishCategory` (`src/types/menu.types.ts`, ids as strings): prices through `Number()`, non-https images to `null`, quantity limits defaulting to 1–10. `available_stock` (a boolean in this endpoint) becomes `isAvailable`; `is_bestseller` and `is_favorite` (the backend's spelling) are optional and map to `false` when absent.
- **Search, Pure Veg and sort run on the phone** over the loaded menu, through `useMenuCatalog` (`__tests__/menu-catalog.test.ts`). A dish whose category is missing from the list still gets a section.
- **Photos load lazily, in `ScrollView` order.** `use-photo-window.ts` is an external store fed by the scroll position and each group's top; a row's photo mounts once within one screen of view. Photos are Cloudinary copies sized to the box (`resizedImage` in `src/lib/cloudinary.ts`), with the cuisine tile (`tileKeyFor` in `src/constants/category-tiles.ts`) underneath.
- **The sticky slot:** the ScrollView's single sticky slot belongs to the category rail, so `MenuScreen` draws the stuck section header as an overlay positioned by `useScrollSpy`'s onLayout measurements.
- **States:** skeleton on first load, error with Retry, "menu is being updated" when empty, and pull-to-refresh. Coming back to the tab refetches a menu older than 30 s.
- **Add limits:** Add respects `minQty` / `maxQty` (`src/lib/order-quantity.ts`) and adds to the on-phone cart (the Cart API is a later step).
- **No rating anywhere:** ratings are admin-only, so there's no star, no Rating sort and no ★ in the header. There's no Half/Full either. BESTSELLER (tag and sort) appears only while some dish carries the flag.

Favourites keeps the sample menu with its own `FavouriteRow` until the Favourites API step.

**The product detail screen shows real dishes and sample ones** (`src/components/pages/product-detail/`, design: `Product Detail.dc.html`), opened from Menu rows and the Home hero and rails.

- **Resolution:** `useDishPage` resolves `dishId` to a real dish from the `['menu']` query first (no extra request), then to the sample `byId`.
- **A real dish:** `dishToPage` gives it the page's shape. It shows the photo, name, veg mark, price with MRP and "% OFF", description, sold out, and quantity within its limits. It has no rating or reviews, prep or serves, spice, add-ons, notes or pairings, since the API carries none.
- **A sample dish** renders as before: its long-form content — copy, ingredients, rating, reviews, add-ons, pairings — comes from `dishDetailOf()` in `src/data/dish-details.ts`; six dishes are written up in full and the rest fall back to their menu one-liner with no rating. Salad, breads, drinks and desserts take no spice level, add-ons or notes. The gallery pages through `detail.gallery`: the design's three frames (hero, close-up, plated), each filled with the one dish photo until more are shot; an unphotographed dish shows a single cuisine tile with no pager.

**The Cart is mock-only too, apart from its address** (`src/components/pages/cart/`, design: `Cart.dc.html`). Its lines are the real cart store and its delivery card shows the real current address (`useCurrentAddress`), but fees, the ₹199 delivery minimum, offers (JJ100 / WELCOME15 / FREEDEL) and tip presets come from `src/data/checkout.ts`, and the ETA from `SERVICE`. Every order is delivered: there is no takeaway or dine-in. Top to bottom: the delivery card, the lines (their own `LineStepper`, not the shared `QuantityControl`), coupon, tip, bill. `priceCart()` in `use-cart-bill.ts` does the arithmetic (`__tests__/cart-bill.test.ts` pins it): GST on the pre-discount item total, then delivery fee, packaging and tip. A chosen coupon the cart doesn't qualify for stays chosen but unpriced. A fresh cart starts on JJ100 and a ₹20 tip, as the design does. Change opens the saved-address list; Proceed to Pay is disabled for an address the kitchen won't deliver to, and otherwise only toasts: there is no payment screen yet.

When the API phase starts, these are the seams:

| Swap                                                                                      | Keep                                                                                                                              |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| the bodies of `src/data/menu.ts` (Home, Favourites and sample dish pages only — the Menu tab is real) and `src/data/restaurant.ts` | From `menu`: `CATEGORIES`, `byId`, `bestsellers()`, `byCategory()`. From `restaurant`: `isOpenAt()`, `SERVICE`, `OPENS_AT_LABEL`. |
| `HomeScreen`'s `isLoading` `setTimeout`                                                   | the `SkeletonRail` it already gates                                                                                               |
| the `require()` values in `src/data/dish-images.ts`, swapped for API URLs                 | `DISH_IMAGES`' slug keys, and `ImageTile`, which renders either a bundled module or a URL                                         |
| the body of `src/data/dish-details.ts`                                                    | `dishDetailOf()` and its `DishDetail` shape, `DEFAULT_SPICE`, `PORTION_SERVES`                                                    |
| the body of `src/data/checkout.ts`; `priceCart()` becomes a display of the server's quote | `CHARGES`, `MIN_DELIVERY_ORDER`, `OFFERS`, `TIP_PRESETS`, and the `CartBill` shape (the address is already real)                  |

`priceOf()` in `menu.ts` prices a portion; the product detail screen uses it — preserve it during the swap.

New endpoints go in `src/lib/api/endpoints.ts` and a `src/lib/api/<domain>/<domain>-api.ts` module; wire types stay in `src/types/api.types.ts` and are mapped to app types inside the API module.

### Shared Data

Shared mock data lives in `src/data/` (`menu.ts`, `restaurant.ts`) and its types in `src/types/`. Page-only components live in `src/components/pages/<feature>/components/`; anything reusable belongs in `src/components/custom/` or, if it is a token-only primitive, `src/components/ui/`.

### Dish Photography

Photos are bundled in `src/assets/images/` and mapped to dishes by slug id in `src/data/dish-images.ts`. `menu.ts` attaches them in its `MENU.map`, so a dish's `image` is set purely by adding a key to that map.

Only a few dishes are shot. Anything absent from `DISH_IMAGES` renders `ImageTile`'s tinted cuisine tile instead, so an unphotographed dish is a complete card rather than a hole — never add a placeholder image for one.

Metro only bundles `jpg`, `jpeg`, `png`, `webp` and `gif`. `.avif` and `.jfif` are **not** in `assetExts`: convert them before adding, or the bundler silently fails to resolve the `require()`.

## Environment

`.env` at project root. `API_URL` and `ENVIRONMENT` are defined there.

## Code Quality

ESLint (`@react-native` ruleset) + Prettier (single quotes, trailing commas) + Husky pre-commit hooks. Run `npm run lint` before committing if hooks don't fire.

Refs to React Native components take their instance types — `useRef<TextInputInstance>`, `useRef<ScrollViewInstance>`, `forwardRef<TextInputInstance, …>` — not the component (`useRef<TextInput>`): React Native 0.87's strict TypeScript API types a ref by what it holds.

## Android Requirements

- Java 17 (OpenJDK Temurin) — strictly required by Gradle
- Android Studio Panda 3 (2025.3.3)
- Node ^22.13.0, ^24.3.0 or ≥ 26 (React Native 0.88's `engines`)
- Min SDK: API 26 (Android 8.0)

## Android APk

- cd android
- ./gradlew clean
- ./gradlew assembleRelease (an APK, for side-loading only)
- ./gradlew bundleRelease (the AAB that Google Play takes: `android/app/build/outputs/bundle/release/app-release.aab`)

Release signing reads `MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_KEY_ALIAS`,
`MYAPP_UPLOAD_STORE_PASSWORD` and `MYAPP_UPLOAD_KEY_PASSWORD` from the Gradle
user home (`C:\Users\<you>\.gradle\gradle.properties`), **never** from
`android/gradle.properties`, which is in git. The upload keystore lives outside
the repo. Never commit a keystore or its password.

A release build is shrunk by R8 and a debug build is not, so a dependency or
build-tool upgrade is not checked until a release APK has run on a phone.
`android.r8.strictFullModeForKeepRules=false` in `android/gradle.properties`
keeps AGP 8's meaning of library keep rules: with AGP 9's default, R8 stripped
the constructor of WorkManager's Room database (via react-native-maps) and the
release app crashed at launch, while the debug app was fine.

## for run in local after apk

- adb uninstall com.jjskitchen.app
- npm run android

## Dependency versions are exact

Every entry in `package.json` is an exact version, and `package-lock.json` is
committed: together they are the record of what the app is built with. `.npmrc`
sets `save-exact=true`, so `npm install <pkg>` keeps it that way. Install with
`npm ci`; upgrade a library on purpose, one at a time, and check its changelog.
A `^` range once let `npm install` pull react-native-screens 4.30.1 in silently,
and with it the Android ≤12 grey veil (see Navigation). A patch in `patches/` is
for one exact version: bump the library and the patch must be remade.

### Metro is pinned to React Native's

`metro`, `metro-cache` and `metro-transform-worker` are devDependencies pinned
to the Metro version React Native's CLI uses
(`npm view @react-native/community-cli-plugin@<rn version> dependencies.metro`).
Nothing imports them: they exist so there is one Metro. uniwind's Metro config
swaps in its own transformer, which loads these packages from wherever uniwind
resolves them, and its peer dependencies accept any version — unpinned, npm
installs the newest Metro beside React Native's. One Metro then transforms and
the other serialises, and `bundleRelease` fails with
`Unexpected module with full source map found` (debug builds never serialise a
source map, so they hide it). **Bump these three with every React Native
upgrade.** `__tests__/metro-single-copy.test.ts` fails if they drift.

### `glob` 8 under babel-plugin-module-resolver

`overrides` gives babel-plugin-module-resolver (the `@/` alias) `glob` 8.1.0.
Its latest release asks for glob 9, and every glob from 9.0.0 to 14.0.1 is in
an `npm audit` advisory. glob 14 is not a drop-in: its CommonJS build has no
default export, and the plugin calls `glob.default.hasMagic`, so every `@/`
import fails to compile. glob 8 is the API the plugin was written against and
is outside the advisory; npm prints a deprecation notice for it on install.
Drop the override once the plugin ships a release on a fixed glob. Never run
`npm audit fix --force`: it downgrades the plugin instead.

## After any dependency change, reset the Metro cache

Run `npm run start:reset` (not `npm start`) after anything that rewrites
`node_modules` — `npm install`, `npm ci`, a lockfile bump, a dependency upgrade.

`react-native-worklets` compiles its worklet "unpackers" into JS at build time
via its Babel plugin, and `libworklets.so` evaluates those strings at startup.
The two sides are version-locked. Metro's transform cache is keyed on file
contents, not on the installed plugin version, so after an upgrade it will
happily replay JS built by the _previous_ worklets plugin against the _new_
native library. The mismatch aborts the process on the JS thread before any app
code runs:

```
Fatal signal 6 (SIGABRT) in tid … (mqt_v_js)
Abort message: 'jsi.h: Object facebook::jsi::Value::getObject(Runtime &) &&:
                assertion "isObject()" failed'
  #02 libworklets.so  jsi::Value::getObject
  #03 worklets::UnpackerLoader::installUnpacker
```

It looks like a native/build failure, but the build is fine and Gradle reports
no error — only the JS is stale. `--reset-cache` is the fix; a Gradle clean is
not, and will cost a long rebuild for nothing.

## After upgrading a native library, clear its CMake cache

`android/build.gradle` and `android/app/build.gradle` move every CMake build
to a short path (`C:/cxx/<module>`, and `C:/c/a` for the app) to stay under
Windows' path-length limit. Those folders live outside `node_modules`, so
`npm install` never clears them. When a library that other modules link
against is upgraded, the dependants keep its old build folder baked into their
cached configuration and the native build fails:

```
ninja: error: '…/node_modules/react-native-worklets/android/build/intermediates/
  cxx/Debug/<old hash>/obj/arm64-v8a/libworklets.so', needed by
  '…/libgesturehandler.so', missing and no known rule to make it
```

Delete the upgraded library's folder and its dependants' under `C:/cxx`, plus
`C:/c/a`, and build again. For `react-native-worklets` that is `C:/cxx/react-native-worklets`,
`C:/cxx/react-native-reanimated` and `C:/cxx/react-native-gesture-handler`.
`grep -rl <old hash> C:/cxx` lists every folder that still points at it.
