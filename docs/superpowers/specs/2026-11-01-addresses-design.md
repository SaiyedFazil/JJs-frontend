# Saved addresses: select, add, edit, delete — design

Date: 2026-11-01
Design source: `Addresses.dc.html` from the Claude Design project `4037f026-15ef-4f63-b3c6-6a5a76d05b27`, saved verbatim on 2026-11-10 at **`docs/design/Addresses.dc.html`**, with the runtime it loads (`docs/design/support.js`, which draws the mockup and carries no design content). Standalone Claude Design closes on 14 December 2026, so that copy is the visual reference. Wherever this document says "as designed", the spacing, sizes, radii and type come from that file, translated to the nearest `global.css` tokens.
Backend contract: `D:\JJs\JJs-Backend\docs\frontend-address-delivery-zone-guide.md` (commit `b5a13dc`, live on `main` since `38a79bd`). Re-reviewed against the code on 2026-11-10: the only later commit (`eb0f342`) adds the missing order-tables migration, and the address and lookup behaviour matches the guide.

## Why

Four places in the app pretend to know where the customer is:

- the Home header prints a constant (`'351 Maison Street, Bandra W'`, under a hard-coded "Deliver to · Home"), and Home's `StatusStrip` prints the mock `SERVICE.distanceKm`;
- the Menu tab's top bar prints another constant (`ADDRESS = '351 Maison Street'` in `MenuScreen.tsx`, shown as "Delivery to 351 Maison Street · 30 min");
- the Cart's delivery card reads the mock `DELIVERY` from `src/data/checkout.ts`, and its **Change** button toasts "Saved addresses are coming soon";
- Profile → **Saved Addresses** toasts the same.

The backend now has real saved addresses with map pins, a delivery zone (`is_serviceable`, `distance_km`), and its own Google lookups (`/user/location/*`). This feature replaces all four placeholders with the real thing, built to the `Addresses.dc.html` design and working the way customers expect from other delivery apps: pick an address, add one from GPS or search with a draggable map pin, edit, delete.

Orders aren't placed yet (Proceed to Pay still toasts), but the address chosen here is the one the order will go to when payment exists.

## Decisions the owner made

1. **The last address a customer picks becomes their address everywhere.** Picking an address makes it the server's default (`is_default: true` via `PATCH /user/address/:id`). The Home header, the Cart, the next launch and any other phone the customer signs in on all show it.
2. **The backend contract is the guide above.** Every address needs a map pin; an address outside the delivery zone can be saved but not delivered to; the app never calls Google's Geocoding or Places APIs itself.
3. **The design is `Addresses.dc.html`**, made dynamic and given the states it doesn't draw (loading, errors, out of zone, no pin).
4. **Google:** the app's key is for the Maps SDK only (showing the map). All address lookups go through the backend's server key.

## Goals

- One address list, reachable from the Home header, the Menu top bar, the Cart's **Change** and Profile → **Saved Addresses**.
- Add an address three ways: from GPS ("Use current location"), from search, or by moving the map.
- Edit and delete, with the delete confirmation from the design.
- The Cart and the Home header show the current address and whether the kitchen delivers there.
- The Cart can't reach Proceed to Pay with an address the kitchen won't deliver to.
- Everything comes from the API; nothing in this feature is mocked.

## Non-goals

- Placing the order or payment.
- Drawing the delivery zone on the map (the API doesn't return the radius).
- Road distance or a real ETA. Distance is the API's straight-line `distance_km`; the ETA stays the mock `SERVICE.etaMinutes`.
- Themed (warm-beige) map tiles. The map uses Google's standard style; the pin, chips and sheet carry the brand.
- Detecting which saved address the customer is standing at on launch.
- Google Maps on iOS. `react-native-maps` uses Apple Maps on iOS by default, which needs no key; switching iOS to Google is a later change.
- Queuing adds or edits made offline.
- Anything in the admin panel or rider app.

## Anti-goals (failures even if it "works")

- Any call from the app to `maps.googleapis.com` or `places.googleapis.com` for lookups.
- A failed lookup (429, 502, 503, no address found) that stops the customer typing their address by hand.
- An unserviceable or unpinned address reaching Proceed to Pay.
- Losing what the customer typed in the form when they go to search and come back.
- A map that re-geocodes on every frame of a drag (cost, and the backend's 30/min limit).

## Constraints

- Everything in `CLAUDE.md`: Uniwind classes over `StyleSheet` (layout-from-runtime-values only), `src/components/ui/` primitives, colours only from `src/global.css` tokens, `__tests__/src-structure.test.ts` layout and dependency rules, `npm run start:reset` after the dependency install.
- **No new colours.** Every colour the design uses already exists in `global.css`: `info-teal` and `pool-50` (location actions), `veg` (selected badge, contact toggle on), `chili` and `chili-50` (delete, out-of-zone), `ember`, `ember-50`, `ember-10`, `wheat-25` (type tiles). Two of them have no utility class yet, so they get semantic names over the existing values: `tile-pool` (pool-50: the location tiles and the Office tile) and `tile-wheat` (wheat-25: the Other tile). `Text` gains an `info` tone for the teal labels.
- React Native 0.86 runs only on the New Architecture, so every native library must support it.
- API rules from the guide: `contact` and `pin_code` sent as numbers; `PATCH` bodies carry only the editable fields; latitude and longitude always travel together; autocomplete input is 3–200 characters; lookups are capped at 30 a minute and 500 a day per customer.
- API rules from the backend code (not spelled out in the guide):
  - **Trim every text field before sending.** The server accepts whitespace-only text as "filled".
  - **Empty optional fields:** on create, leave them out; on edit, send `null` to clear them. An empty `custom_label` is a 400.
  - **`custom_label` is sent only when `label` is `other`.** Sending it with Home or Office is a 422, and switching an address to Home or Office clears it on the server.
  - **Length limits:** the server allows 50 characters for floor and custom name and 255 for every other text field. Longer text gets a 500 from the database instead of a clear 400. **The app validates every field itself** (see *Validation* under the address form), with limits at or under the server's, so the backend needs no change.
- The server is the only authority on the delivery zone (kitchen at `22.9931559, 72.5219789`, 5 km radius). The app copies the kitchen pin only as the map's opening centre (see the fallback centre); it never decides serviceability itself.

## Prerequisite fix: keep the customer signed in

**Why it blocks this feature.** On Render, the backend's access token lasts **15 minutes** (`ACCESS_TOKEN_EXPIRATION=15m`) and its refresh token 30 days. The app never renews the access token. Today, any 401 makes `api-client` wipe the stored tokens while the screens stay signed in.

This hasn't hurt yet, because only Edit Profile calls a signed-in endpoint. Addresses change that: Home, Menu and the Cart load them on every launch. Without this fix, a customer who opens the app more than 15 minutes after signing in would get errors on every screen, and then the OTP login on their next launch.

**The fix**, in `src/lib/api/api-client.ts`, which stays the only file that touches the HTTP client:

- **Renew once, then retry.** On a 401 whose `data.code` is `ACCESS_TOKEN_EXPIRED`, for a request that carried the session's token, the client calls `POST /user/auth/refresh-token` with `{ refreshToken }`. The reply is `{ status, message, data: { accessToken, refreshToken } }`. The client saves the new pair and retries the original request once.
- **Only one renewal at a time.** Requests that fail while a renewal is running wait for that same renewal. This is required: a refresh token works once, and the server treats a second use as theft and ends all of the customer's sessions.
- **Never renewed:** requests that set their own `Authorization` header (OTP verify and resend, which use the pre-verify token), and the refresh call itself.
- **Renewal refused, or any other 401 on a session request:** sign the customer out on this device without calling the server's logout. That clears the tokens, profile, avatar and notification copies, and the address cache, so the app shows Login instead of half-signed-in screens.
- **Renewal fails with no response** (a timeout, or no network): keep the session. The original request fails like any other network error and can be retried.
- **No new store imports in `lib/`.** The client reads and saves tokens through handlers that `auth.store` registers once (`getAccessToken`, `getRefreshToken`, `onRefreshed`, `onExpired`). A request made straight after OTP sign-in therefore already has the in-memory token, even though `setAuth` writes to MMKV a tick later (that behaviour is pinned by `auth-store.test.ts` and stays).
- **Endpoint:** `ENDPOINTS.AUTH.REFRESH_TOKEN = '/user/auth/refresh-token'`. The commented-out entry there has the wrong path.

No screen changes. Login, OTP, Edit Profile and logout behave exactly as before, except that they now survive token expiry.

## What the customer sees

### 1. Address list ("Select delivery address")

Built as drawn in the design's list screen, top to bottom:

- **Top bar** (white, hairline bottom border): back button and the title. The title is "Select delivery address", or "Saved addresses" when opened from Profile. Behaviour is identical either way.
- **Search field** (sunken, magnifier icon, "Search for area, street name…"). It is a button that looks like a field: tapping it opens Place search (section 3).
- **Use current location** row (teal icon tile, "Enable GPS for precise delivery", chevron). Runs the location flow (section 4), then opens the form at the device's position.
- **Add new address** row (dashed ember border, plus tile, "Save home, office or anywhere else"). Opens the form at the device's position if location is already allowed, otherwise at the fallback centre.
- **SAVED ADDRESSES** heading, then one card per address in the server's order (default first, then most recently updated).
- **Sticky bar**: "Deliver to {title}" in ember, shown while there are addresses.

**Address card.** Radio, type tile (Home, Office or Other icon on its tint), title, the address on up to two lines, the receiver line when it is someone else, then **Edit** and **Delete**. The chosen card has the ember border, ember radio, soft ember shadow and the green "CURRENTLY SELECTED" badge across its top edge.

- **Title:** `home` → "Home", `work` → "Office" (the design's word; the API value stays `work`), `other` → `custom_label`, or "Other" when it has none.
- **Address line:** flat/house, floor, building, area/street, city and PIN, in that order, skipping empty parts.
- **Icons:** lucide glyphs (`Home`, `Briefcase`, `MapPin`) in the design's tinted tiles, instead of the design's emoji, to match the rest of the app.
- **Receiver line:** "Name · +91 98200 43310", shown only when the address's phone number isn't the signed-in customer's own.

**Delivery state on each card**, from `is_serviceable` and `distance_km`:

| State | Card |
|---|---|
| Deliverable | As designed, with "1.9 km away" in small muted text after the address. |
| Out of zone (`false`, number) | Muted, radio disabled, a chili line "We don't deliver here yet · 7.2 km away". Edit and Delete still work. Tapping the card says so in a toast; it can't be chosen. |
| No pin (`false`, `null`) | A chili line "Location needed" and a **Pin on map** button that opens the form for this address. Can't be chosen until pinned. |

**When the default isn't deliverable.** The server can leave an out-of-zone or unpinned address as the default without the customer choosing it: it makes a first address the default whatever its status, and deleting the default hands it to the most recently updated address. The app **never moves the default on its own**; only the customer's pick does (decision 1). In that case:

- no card is preselected and no card shows the "CURRENTLY SELECTED" badge;
- the default card shows its out-of-zone or no-pin line, plus a muted "Current address" tag;
- the sticky bar is disabled and reads "Choose an address we deliver to" until the customer taps a deliverable card.

**Choosing.** Tapping a deliverable card moves the radio and badge locally. **Deliver to {title}** commits: if the choice isn't already the default, it makes it the default (optimistically: the cache flips at once and the screen goes back; on failure the cache rolls back and an error toast shows). Then it goes back to wherever the list was opened from, and that screen shows the toast "Delivering to {title}". If the choice is already the default, the bar just goes back.

**Getting the toast onto the screen below.** Use the pattern `ProfileMain` already uses for Edit Profile: go back with a `toast` route param, show it, then clear the param. Home, Menu, Cart and ProfileMain each accept an optional `toast` param for this.

**Empty.** The design's empty state: pin well, "No saved addresses yet", "Add your first delivery address so we know where to bring the smoky goodness.", **Add an address**. No sticky bar.

**Loading.** Three skeleton cards (`SkeletonCard`) under the two action rows. The cold-start skeleton is skipped when a cached list exists (see Data).

**Error.** `ErrorState` with a retry, under the action rows, so adding an address still works.

**Delete.** The design's dialog: chili icon well, "Delete this address?", "“{title}” will be removed permanently. This can't be undone.", **Keep it** and **Delete** (red). It reuses the app's `ConfirmDialog`. The card disappears optimistically; on failure it comes back with an error toast. Deleting the default lets the server hand the default to the next address; the list refetches. Toast: "Address deleted".

### 2. Address form (add and edit)

One screen, as the design draws it: a map across the top with the form in a sheet below it.

**Map** (about 280 px tall):

- A live Google map (`react-native-maps`, Google provider on Android).
- A fixed ember pin at the centre. **The map moves under the pin**; the pin itself never moves.
  - While the map is dragged, the pin lifts and its shadow shrinks.
  - When the map settles, the pin drops back.
  - A gentle idle bob, like the design's, is fine but optional.
- The dark chip "Move the map to set your exact spot" at the top centre.
- A back button at the top left.
- **Locate me** (white chip, teal) at the bottom right. It runs the location flow and animates the map to the device's position.
- Compass, zoom controls and map toolbar are off.
- The pin overlay is drawn in React (an SVG or lucide pin with `pointerEvents="none"`), not a map Marker, so it stays centred.

**The sheet** overlaps the map's bottom edge, with a grabber and the title "Add address details" (add) or "Edit address" (edit), as designed.

**When the pin settles.** About 400 ms after the camera goes idle, and only if the centre moved more than about 10 m since the last lookup, call `GET /user/location/reverse-geocode`. Show the result in the **area card**:

- **The area card:** a pin icon, the area and city in bold, the state and PIN under it, and **Change** (which opens Place search, section 3).
  - When the lookup has no area, the bold line falls back to the street, then to the first part of `formatted_address`.
  - After a search pick, the bold line is the picked place's name (its `primary_text`) until the map is moved. BUILDING is not filled from that name, because it may be an area rather than a building.
- **While the lookup runs:** the card shows "Locating…" and Save is disabled.
- **Out of zone:** a chili banner under the card, "We don't deliver here yet · 7.2 km away". Saving is still allowed.
- **No address found** (`address: null`): the card says "We couldn't name this spot, add the details below", and the fields stay editable.
- **Lookup failure** (429, 502 or 503): the card shows the server's message with a **Retry** link, and the form stays usable. The lookup is optional; only the pin is required.

**Form fields** (labels as designed: small caps, muted):

| Field | Required | Source |
|---|---|---|
| FLAT / HOUSE NO. | yes | typed → `address_line1` |
| FLOOR (OPT.) | no | typed → `floor` |
| BUILDING / APARTMENT | yes (as in the design) | lookup `building`, editable → `building` |
| AREA / STREET | yes | lookup `street` + `area` joined with ", ", editable → `address_line2` |
| LANDMARK (OPT.) | no | typed → `landmark` |
| CITY, STATE, PIN CODE | yes | from the lookup and shown only in the area card. **Each one appears as a field only when the lookup didn't supply it** (or failed). PIN is 6 digits. |
| SAVE AS | yes | Home / Office / Other chips, Home selected on a new address as designed; **Other** reveals CUSTOM NAME (optional) → `label`, `custom_label` |
| Add contact details | toggle | off → the signed-in customer's own name and number are sent; on → receiver's name (required) and phone (required, 10 digits, starting 6–9) |

**How lookups fill fields.** Each lookup refreshes the area card plus city, state and PIN. It also refreshes BUILDING and AREA / STREET, **unless the customer has typed in that field**: a field the customer edited is never overwritten by a later lookup.

**Validation.** The app checks every field before anything is sent. Its limits are at or under the server's, so a server error over a field should never reach the customer.

| Field | Required | Length in the app | Server allows | Other rules | Message |
|---|---|---|---|---|---|
| Flat / house no. | yes | 1–100 | 255 | must contain a letter or digit | Enter your flat or house number |
| Floor | no | up to 20 | 50 | | |
| Building / apartment | yes | 1–150 | 255 | must contain a letter or digit | Enter your building or apartment name |
| Area / street | yes | 2–255 | 255 | must contain a letter or digit | Enter your area or street |
| Landmark | no | up to 100 | 255 | | |
| City | yes, when shown | 2–60 | 255 | no digits | Enter your city |
| State | yes, when shown | 2–60 | 255 | no digits | Enter your state |
| PIN code | yes, when shown | exactly 6 digits | 6 digits | digits only, can't start with 0 | Enter a valid 6-digit PIN code |
| Custom name (Other) | no | up to 30 | 50 | blank shows "Other" | |
| Receiver's name | yes, when the toggle is on | 2–50 | 255 | no digits | Enter the receiver's name |
| Receiver's phone | yes, when the toggle is on | exactly 10 digits | 10 digits | starts with 6, 7, 8 or 9 | Enter a valid 10-digit mobile number |
| Search (Place search) | | up to 200 | 3–200 | searches from 3 characters | hint: "Type at least 3 letters" |

Why some limits are tighter than the server's:

- **Custom name is 30**, because it becomes the address title in "Deliver to {title}", the Home header, the Menu bar and the Cart. Even so, every title truncates with an ellipsis rather than wrapping.
- **Floor is 20**, which fits anything real ("Ground", "Mezzanine", "12th").

Names and places may be in any script (Gujarati, Hindi, English), so "no digits" and "must contain a letter or digit" are the only character rules. Nothing checks for A–Z.

How the inputs behave:

- **Every input has `maxLength`,** so the customer can't type past the limit. The custom name shows a live counter ("12/30").
- **Phone and PIN** open the number pad and keep digits only. A pasted "+91 98200 43310" or "098200 43310" becomes "9820043310", and a pasted "380 009" becomes "380009".
- **Names, building, area, city and state** capitalise words. Flat, floor and PIN have autocorrect off. Every input is a single line.
- **Before checking and sending,** each value is trimmed and repeated spaces collapse to one, so "   " counts as empty.
- **Values from a lookup** are cut to the field's limit when they fill it. This should be rare, since Google's names are short.

When errors appear:

- A field is checked when the customer leaves it after typing in it, and every field is checked on Save.
- Save stays tappable, except while a lookup or the save is running. Tapping it with errors shows each one under its field (`TextField`'s error line) and scrolls to the first.
- An error clears as soon as the customer types a value that passes.

Old addresses on edit:

- **Limits apply only to fields the customer changes.** A saved value longer than the app's limit is kept as it is, and that input's `maxLength` grows to fit it, but never past the server's limit. Otherwise Android would cut the text on screen.
- **Addresses saved before Building existed** have none. The form asks for one on their next edit, as for a new address.

The server's 400 `errors[]` mapping (below) stays as a safety net. The rules live in `src/lib/address-validation.ts` and the limits in `src/constants/address-fields.ts`, so the inputs and the checks share one set of numbers.

**Save bar.** "Save address" or "Update address", disabled while a lookup or save is running. It shows a spinner while saving.

On save:

- **Add:** `POST /user/address` with the pin, the lookup's `formatted_address` and `place_id`, and `location_source`:
  - `gps` when the pin came from the device and wasn't moved;
  - `manual` when it came from a search pick and wasn't moved;
  - `map` once the customer has moved the map.

  A new **deliverable** address is sent with `is_default: true`, so it becomes the current address (decision 1). Out-of-zone addresses aren't made default; the server still makes a customer's first address the default.
- **Edit:** `PATCH /user/address/:id` with only the editable fields that changed, **plus latitude and longitude every time**. That satisfies the backend's rule for unpinned addresses at no cost.
- **On success:** update the cache, go back to the list, toast "Address saved" or "Address updated".
- **On a 400 with `errors[]`:** map each `property` to its field's inline error. Any other failure toasts the server's `message` and keeps the form as it is.

**Edit specifics.** The form opens on the saved values, with the map on the saved pin. **There is no automatic lookup on open**, so the saved building and area aren't replaced; lookups start only once the customer moves the map. For an unpinned address, the map opens on the device's position (or the fallback centre), and the customer must settle the pin before Save is enabled.

**Pre-filling the contact toggle on edit.** Off when the address's phone equals the signed-in customer's phone; on, with that name and number, otherwise.

**When the customer's own number won't do.** The server requires a 10-digit contact number. If the signed-in customer's own phone isn't one, the toggle starts on and asks for a receiver number, because sending their own would be refused.

### 3. Place search

A full screen:

- **Top bar:** back button and an auto-focused field, "Search for area, street name…".
- **Use current location** row at the top of the results, when search was opened from the list. Opened from the form's **Change**, the row is left out, because the form already has **Locate me**.
- **Results:** primary text in bold, secondary text muted, and "1.9 km" on the right when known.

Behaviour:

- No request below 3 characters (the hint "Type at least 3 letters" shows instead). Keystrokes are debounced by 300 ms.
- A request still in flight is cancelled when a new one starts (axios `signal`), and out-of-order responses are ignored.
- **Session token:** made on the first keystroke and sent with every autocomplete and with the final place call, then discarded. A UUID v4 from a small helper (Hermes has no `crypto.randomUUID`; the token isn't a secret, so `Math.random` is acceptable).
- **Picking a result:** `GET /user/location/place/:placeId`, then:
  - opened from the list → open the form at that place, pre-filled from the result;
  - opened from the form's **Change** → go back to the form with the result (`navigation.popTo('AddressForm', { picked })`). The form moves the map to it and applies it like any lookup, keeping fields the customer typed.

States:

| State | Shows |
|---|---|
| Loading | a spinner row |
| No results | "No places found, try a nearby landmark" |
| 429, 502 or 503 | the server's message, **Retry**, and **Enter address manually** (opens the form at the device position or fallback centre) |

### 4. Location permission and GPS

Shared by the list's "Use current location", the form's "Locate me", the "Add new address" start and search's "Use current location":

1. **Already granted:** get a fix (high accuracy, 10 s timeout, a cached fix up to 60 s old is fine). If high accuracy times out, retry once at low accuracy.
2. **Not asked yet, or denied but askable:** show the design's bottom sheet first:
   - teal pulsing icon;
   - "Turn on location?" and "JJ's Kitchen needs your location to detect your address automatically and deliver accurately.";
   - **Allow location access**, which then shows the system prompt;
   - **Enter address manually**, which opens the form at the fallback centre.
3. **Blocked** (asked before, "don't ask again"): the same sheet, worded "Location is off for JJ's Kitchen", with **Open settings** (`Linking.openSettings()`) and **Enter address manually**.
4. **Location services off** (Android, position unavailable): the sheet worded "Your phone's location is off", with **Turn on location**, which opens the system location settings (`android.settings.LOCATION_SOURCE_SETTINGS`), and **Enter address manually**.
5. **Approximate location only** (Android 12+ "approximate"): use it, and show a small note on the form: "Precise location is off, so move the map to your exact spot."

**Platform setup:**

- **Android manifest:** `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, and `<meta-data android:name="com.google.android.geo.API_KEY" android:value="@string/GOOGLE_MAPS_API_KEY"/>`. `react-native-config` already exposes `.env` keys as string resources.
- **iOS:** `NSLocationWhenInUseUsageDescription` in `Info.plist`.

**Fallback centre:** a constant in `src/constants/map.ts` set to the kitchen pin, `22.9931559, 72.5219789`. Every deliverable address is within 5 km of it, so it's the most useful place for the map to open when there's no GPS and no saved pin. It's only a starting view: serviceability always comes from the server.

### 5. The Cart's delivery card

Built from the current address (the default):

| State | Card | Proceed to Pay |
|---|---|---|
| Deliverable | "Delivering to {title}", the address line, **Change**; strip: "Arrives in ~30 min · 1.9 km away" | enabled (still toasts until payment exists) |
| Out of zone | chili note "We don't deliver to {title} · 7.2 km away", **Change** | disabled, label "Choose a deliverable address" |
| No pin | "Location needed for {title}", **Pin on map** (opens the form) | disabled |
| No addresses | "Add a delivery address", **Add** (opens the form) | disabled, label "Add an address to continue" |
| Loading with no cached list | one skeleton line in the card | disabled |

**Change** opens the address list. When the list commits a choice, the Cart shows the toast "Delivering to {title}".

### 6. The Home header

"Deliver to · {title}" over the address line. **The whole block becomes a button** that opens the address list. Its chevron already suggests it does. States:

- **No addresses:** "Deliver to" over "Add delivery address".
- **Loading with no cache:** "Finding your address…" (muted).
- **Out of zone or no pin:** the title in chili ("Not delivering here").

Home no longer renders `StatusStrip` (it is still in the repo but unused), so there is no mock distance on Home to replace, and `StatusStrip` is left untouched. Everything else on Home stays mock.

### 6a. The Menu top bar

`MenuTopBar` shows "Delivery to {title} · 30 min" from the current address instead of the `ADDRESS` constant. Tapping it opens the address list. It uses the same no-address and not-delivering wording as the Home header.

### 7. Profile

**Saved Addresses** opens the address list titled "Saved addresses".

## Data and state

- **TanStack Query v5** is introduced with this feature, as planned in `CLAUDE.md`. Addresses are its first use: one `QueryClient` in `src/lib/query-client.ts`, provided in `AppProviders`. *(Builder's call: it gives caching, background refetch, optimistic mutations with rollback, and invalidation, which this feature needs and which the rest of the API work will reuse.)*
- **The list query** (`['addresses']`) is the only source of truth. The current address is derived from it: the address with `is_default`, or the first one if none is flagged.
- **Fast first paint:** every successful list fetch also writes the mapped list to MMKV (`src/lib/storage.ts`). The query starts from that as `initialData` with `initialDataUpdatedAt: 0`, so the Home header and the Cart render immediately on launch and refetch straight away. This matters on a slow mobile connection, where the first answer can take seconds.
- **Mutations:**
  - **Make default:** optimistic flip of `is_default` across the cached list, rolled back on error.
  - **Create and update:** write the server's returned address into the cache.
  - **Delete:** optimistic removal.
  - Every mutation ends with an invalidation of `['addresses']`, because the server may move the default.
- **Retries:**
  - The list query retries network and 5xx failures twice, and never retries a 4xx. That covers a dropped mobile connection or a brief server blip.
  - Mutations don't retry. A save that fails with no response still invalidates the list, so an address the server did store appears instead of being added twice.
- **Logout** clears the query cache and the MMKV list, next to the existing avatar and notification-settings resets in `auth.store.logout()`. The device-only sign-out from the session fix clears the same things.
- **The form's state** lives in a page hook (`use-address-form`): field values, which fields the customer has touched, the pin, `location_source`, and lookup status. It's not a store; the screen owns it.

## Code layout

Follows `docs/superpowers/specs/2026-09-27-src-structure-design.md` and the structure test.

| Path | What |
|---|---|
| `src/lib/api/endpoints.ts` | add `ADDRESS` (list, create, byId) and `LOCATION` (reverse-geocode, autocomplete, place) |
| `src/lib/api/address/address-api.ts` | `addressApi`: `list`, `create`, `update`, `remove`, `makeDefault`. Maps wire ↔ app (`contact` arrives as string or number, so it's normalised to a string) |
| `src/lib/api/location/location-api.ts` | `locationApi`: `reverseGeocode`, `autocomplete` (accepts an abort `signal`), `place` |
| `src/types/api.types.ts` | wire shapes: `AddressPayload`, `LocationLookupPayload`, `PlaceSuggestionPayload` |
| `src/types/address.types.ts` | app shapes: `Address`, `AddressLabel`, `Coordinates`, `LocationLookup`, `PlaceSuggestion`, `DeliveryStatus` (`deliverable` / `out-of-zone` / `no-pin`) |
| `src/lib/query-client.ts` | the `QueryClient` |
| `src/lib/address-format.ts` | pure helpers: title, one-line address, delivery status, `buildAddressPatch`, receiver defaults |
| `src/lib/session-token.ts` | UUID v4 for search sessions |
| `src/lib/api/session.ts` | the session handlers `auth.store` registers, so `api-client` can renew tokens without importing a store (only `lib/api/` may import `api-client`) |
| `src/lib/api/api-error.ts` | reading a rejected request: status, the server's message, and whether to retry |
| `src/lib/address-mutations.ts` | the list query, the cache transforms (make default, remove, save) and the four mutations' options, all plain functions so they are testable without rendering |
| `src/lib/address-form-state.ts` | the form's pure reducer, initial state, field visibility and area-card text |
| `src/lib/geo.ts` | metres between two pins (the 10 m lookup threshold) |
| `src/lib/location-permission.ts` | turns Android permission results and position errors into the flow's states |
| `src/components/providers/QueryProvider.tsx` | `QueryClientProvider`, plus the global toast for a failed make-default or delete, which can fail after its screen has closed |
| `src/hooks/use-route-toast.ts` | shows and clears a `toast` route param; goes back with one |
| `src/components/pages/addresses/hooks/use-location-flow.ts` | the permission sheet and GPS flow shared by the list, the form and search |
| `src/lib/storage.ts` | MMKV read/write/clear for the cached list |
| `src/constants/map.ts` | fallback centre, default zoom, lookup debounce and move threshold |
| `src/constants/address-fields.ts` | the per-field length limits from the validation table (app limit and server limit) |
| `src/lib/address-validation.ts` | pure checks and clean-up: trim and collapse spaces, digits-only phone and PIN from pasted text, each field's rule and message, and the whole-form check used on Save |
| `src/hooks/use-addresses.ts` | the list query and the four mutations (shared by Home, Cart, Profile and the address pages) |
| `src/hooks/use-current-address.ts` | the current address and its delivery status |
| `src/hooks/use-device-location.ts` | permission states and getting a fix (used by the list, form and search) |
| `src/components/pages/addresses/AddressesScreen.tsx` | the list |
| `src/components/pages/addresses/components/` | `AddressCard`, `LocationPermissionSheet`, `AddressActionRow` |
| `src/components/pages/addresses/address-form/AddressFormScreen.tsx` | map + form |
| `…/address-form/components/` | `PinMap`, `AreaCard`, `SaveAsPicker`, `ContactToggle` |
| `…/address-form/hooks/use-address-form.ts` | form state, validation, touched fields, lookup on settle |
| `src/components/pages/addresses/location-search/LocationSearchScreen.tsx` | place search |
| `…/location-search/hooks/use-place-search.ts` | debounce, cancel, session token |
| `src/components/custom/ConfirmDialog.tsx` | **moved** from `pages/profile/components/` because Profile, Settings and Addresses now share it; update its imports. Its `PillButton` dependency moves with it to `src/components/custom/PillButton.tsx` (Profile's other users import it from there) |
| `src/types/navigation.types.ts` | `MainStackParamList` gains `Addresses`, `AddressForm`, `LocationSearch` (below) |
| `src/app/MainNavigator.tsx` | register the three screens, so they cover the tab bar |

**Navigation params:**

```ts
type AddressesOrigin = 'home' | 'menu' | 'cart' | 'profile';
type FormStart =
  | { kind: 'device' }                                     // try a silent fix, else the fallback centre
  | { kind: 'fix'; at: Coordinates; approximate: boolean }  // a fix the caller already has
  | { kind: 'fallback' };                                  // "Enter address manually"

Addresses: { from: AddressesOrigin; toast?: string };
AddressForm: {
  addressId?: number;    // set → edit that address; unset → add
  start?: FormStart;     // add, or an unpinned edit: where the map opens (default: device)
  picked?: PickedPlace;  // a search result (lookup + the picked name): opens add at it, or arrives back from Change
} | undefined;
LocationSearch: { returnTo: 'list' | 'form' };
```

- **Going back with a toast:** the list knows its `from`, so it goes back to that screen with the `toast` param (nested for Home, Menu and Profile). The form and the Cart sit in the same stack as the screen below them, so they set `toast` on the previous route and go back.
- **Change in the form:** `popTo('AddressForm', { picked }, { merge: true })` merges into the existing route's params, so an edit keeps its `addressId` when Change returns a place. The form applies `picked` once, then clears it (same pattern as the `toast` param).
- **Search opened from the list** replaces itself with the form, so back from the form returns to the list.

**Changed files outside the feature:**

- `src/lib/api/api-client.ts` renews the session (see the prerequisite fix); `endpoints.ts` gains `AUTH.REFRESH_TOKEN`.
- `auth.store` registers the session handlers. It splits `logout()` into the server call plus a reusable device-only sign-out, which also clears the address cache.
- `HomeHeader` takes the current address and an `onPressAddress`.
- `HomeScreen` drops the `ADDRESS` constant.
- `MenuScreen` drops its `ADDRESS` constant; `MenuTopBar` takes the current address and an `onPressAddress`.
- `MainTabParamList` gives `Home` and `Menu` an optional `toast` param, `ProfileStackParamList` gives `ProfileMain` one already, and `MainStackParamList` gives `Cart` one.
- `DeliveryCard` takes the current address and its state instead of `DeliveryDetails`.
- `CartScreen` uses `useCurrentAddress` and gates the checkout bar.
- `src/data/checkout.ts` drops `DELIVERY`; the ETA stays from `SERVICE`.
- `ProfileScreen` wires its row.
- `CLAUDE.md` updates its Current State (including session renewal), Navigation, State and seam sections.

## Dependencies

| Package | Why |
|---|---|
| `react-native-maps` (exactly 1.29.11) | the map; Google provider on Android, Apple Maps on iOS |
| `@react-native-community/geolocation` (exactly 3.4.0) | device position, and the iOS location prompt |
| `@tanstack/react-query` (^5.107.1) | server state |

**No permissions library.** React Native's own `PermissionsAndroid` reports every state this feature needs: `granted`, `denied` and `never_ask_again` (blocked), and a coarse-only grant means "approximate". On iOS, the geolocation library's authorization request covers it. One fewer native module to prove on the New Architecture.

After installing: `npm run start:reset`, and a fresh Android build.

## Prerequisites from the owner

Both done as of 2026-11-08.

1. **The app's Maps key** in `.env` as `GOOGLE_MAPS_API_KEY` (filled). It is restricted to `com.jjskitchen.app` with the debug SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` and to the Maps SDK for Android. The release and Play App Signing SHA-1s are added before a release build; the release keystore isn't on this machine.
2. **The backend contract live on Render.** The app keeps its current `API_URL` (the Render service). The owner set `KITCHEN_LATITUDE=22.9931559`, `KITCHEN_LONGITUDE=72.5219789`, `DELIVERY_RADIUS_KM=5` and `GOOGLE_MAPS_SERVER_API_KEY` in the Render dashboard, ran the migrations and merged `stage` into `main` (`38a79bd`). Checked live: `/health` is 200, and `/user/address/all-addresses` and `/user/location/reverse-geocode` both answer 401 without a token rather than 404.

   The owner confirmed on 2026-11-10 that the Render service runs without sleeping and is up to date with the backend code and its migrations. Deploying backend changes is the backend team's process; the app needs nothing from it beyond the contract. The app keeps using `API_URL` from `.env`, and no local backend is needed.

   The server key can only be confirmed by a signed-in lookup: if it is wrong, `/user/location/*` returns 503 while the address endpoints keep working.

## Spike gate (before any feature code)

React Native 0.86 is New-Architecture-only, and none of the three native libraries has been run in this app. Before the build starts, a throwaway spike on the owner's Android phone has to show three things:

1. the Google map rendering with the real app key;
2. a GPS fix arriving after the permission prompt;
3. `onRegionChangeComplete` firing as the map is dragged.

If `react-native-maps` fails on 0.86, stop and bring the options back to the owner before choosing a replacement.

## Testing

Unit tests (jest, in `__tests__/`, matching the existing style of testing pure logic and stores):

- `api-client` session renewal:
  - an expired token is renewed once and the request retried;
  - three requests failing together share one renewal;
  - OTP requests with their own token are never renewed;
  - a refused renewal signs out;
  - a renewal with no response keeps the session;
  - a retried request that fails again is not renewed a second time.
- `address-api`: wire ↔ app mapping, including `contact` as a string or a number, `null` optional fields, and the single envelope.
- `address-format`:
  - titles, including Office for `work`, a custom label, and the "Other" fallback;
  - the one-line address skipping empty parts;
  - delivery status for all three states;
  - receiver defaults and edit pre-fill;
  - `buildAddressPatch`: only changed editable fields, always latitude with longitude, `null` to clear, trimmed text, `custom_label` only with `other`, never read-only fields.
  - the create body: empty optional fields left out, and the customer's own name and number when the contact toggle is off.
- `address-validation`:
  - every row of the validation table: required, too short, too long, and each character rule;
  - "   " counted as empty, and repeated spaces collapsed;
  - pasted phone and PIN clean-up (`+91`, a leading `0`, spaces, dashes);
  - names in Gujarati and Hindi accepted;
  - an old saved value over the app's limit accepted while unchanged;
  - city, state and PIN required only when shown, and the receiver fields only when the toggle is on.
- `use-address-form` logic (extracted pure reducer): touched fields protected from lookups, lookup values cut to the field's limit, and the `location_source` transitions (`gps` / `manual` → `map`).
- `session-token`: format matches the backend's rule (`^[A-Za-z0-9_-]{1,36}$`).
- The optimistic make-default and delete cache updates, with rollback.
- `src-structure.test.ts` and the design-token tests stay green.

Manual checks on the device:

- add by GPS, by search and by dragging;
- edit with and without moving the pin;
- pin an old unpinned address;
- delete the default address;
- an out-of-zone address in the list, the Cart and Home;
- permission denied, then blocked, and location services off;
- airplane mode during a lookup;
- the 429 message, by firing many lookups;
- sign in, leave the app for more than 15 minutes, come back: addresses load without a new OTP login.

## Calls made by the builder, not the owner

These are defaults I chose so the owner can check them:

1. TanStack Query introduced now, with the list cached in MMKV for instant first paint.
2. One list screen for all three entry points; only the title differs from Profile.
3. Card tap chooses locally; **Deliver to** commits, optimistically.
4. A new deliverable address becomes the current address immediately.
5. Out-of-zone addresses can be saved (the backend allows it) but never chosen.
6. Building is required, as the design labels it; Custom name for Other is optional ("Other" when blank).
7. "Office" shown for the API's `work`.
8. The receiver line shows only when the phone isn't the customer's own; with the toggle off, the customer's own name and number are sent.
9. City, state and PIN appear as fields only when the lookup didn't supply them.
10. Lucide icons instead of the design's emoji in the type tiles.
11. Standard Google map style; Apple Maps on iOS.
12. Fallback map centre: the kitchen pin.
13. No auto-lookup when an edit opens, so saved details aren't overwritten.
14. The Menu top bar and Home's distance are in scope, so no screen shows a made-up address next to the real one.
15. When the server's default isn't deliverable, nothing is preselected and the app never moves the default itself.
16. Session renewal is fixed as part of this feature, because addresses are the first data loaded on every launch and the 15-minute token would break them.
17. All validation is in the app, with no backend change: the limits in the validation table sit at or under the server's, and the empty-field rules are enforced before sending, so customers see an inline message instead of a server error. Custom name is capped at 30 and floor at 20 for display; the rest follow the server or a practical cap.
