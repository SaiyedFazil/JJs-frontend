# Saved Addresses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the app's four placeholder addresses with the customer's real saved addresses from the backend: pick one, add one (GPS, search or map pin), edit, delete. The Cart, Home and Menu show whether the kitchen delivers to the current address.

**Architecture:**
- **API modules** under `src/lib/api/` map the backend's snake_case wire format to camelCase app types.
- **TanStack Query** owns the address list. The list is cached in MMKV, so the first screen paints instantly, and make-default and delete update the screen before the server answers.
- **Pure logic in `src/lib/`, unit-tested:** formatting, validation, the form reducer, cache transforms and permission classification. The screens under `src/components/pages/addresses/` stay thin.
- **Session renewal:** an interceptor in `api-client` keeps the 15-minute access tokens alive.

**Tech Stack:**
- React Native 0.86 (New Architecture), TypeScript strict
- Uniwind / Tailwind v4 and HeroUI Native
- Zustand, MMKV, axios
- TanStack Query v5, react-native-maps 1.29.11, @react-native-community/geolocation 3.4.0
- Jest 29

**Spec:** `docs/superpowers/specs/2026-11-01-addresses-design.md`. The visual reference is `docs/design/Addresses.dc.html`: open it in a browser, and its "Jump to state" pills show every screen.

## Global Constraints

- **Branch and commits:**
  - Work on branch `feature/addresses`, created from `dev`.
  - End every commit message with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - Commit messages follow the repo's `type(scope): summary` style.
- **Styling (CLAUDE.md):**
  - Colours come only from `src/global.css` tokens: no hex literal outside that file and no `dark:` variant.
  - Use Uniwind classes. Use `StyleSheet` only for layout computed from runtime values.
- **Structure rules,** enforced by `__tests__/src-structure.test.ts`:
  - `lib/` never imports `components/`, `store/` or `hooks/`.
  - Only files under `lib/api/` import `api-client`.
  - `types/` and `constants/` import nothing outside themselves.
  - Every file in any `hooks/` folder is named `use-kebab-case.ts`.
  - Only `src/app/` imports navigators.
  - Every param list lives in `src/types/navigation.types.ts`.
- **Icons:**
  - A lucide icon is always drawn through `Icon` (`src/components/ui/Icon.tsx`) with a literal colour class.
  - A colour an SVG prop needs comes from `useClassColor('text-…')` (`src/components/ui/Gradient.tsx`).
- **Type:** font weight comes from `Text`'s `weight` prop, never `fontWeight`.
- **No direct Google calls:** the app never calls `maps.googleapis.com` or `places.googleapis.com`. Lookups go through `/user/location/*` only. Nobody reads or prints the value of `GOOGLE_MAPS_API_KEY`.
- **Wire rules:**
  - Send `contact` and `pin_code` as numbers.
  - A PATCH carries only editable fields, and always both `latitude` and `longitude`.
  - Trim text and collapse repeated spaces.
  - Leave empty optional fields out on create, and send `null` for them on edit.
  - Send `custom_label` only with `label: 'other'`.
- **Copy:** customer-facing text is exactly as this plan writes it, which comes from the spec and the design.
- **Dependencies:** after any `npm install`, run `npm run start:reset` before running the app (CLAUDE.md).
- **Verification commands:** `npx jest <path>`, `npx tsc --noEmit -p .` and `npm run lint`. Baseline on 2026-11-10: the type check is clean and all 850 tests across 14 suites pass.
- **Test fixtures** live in `test-utils/address-fixtures.ts` at the repo root. Not under `__tests__/`: Jest would run them as a test suite.

## Review Focus

1. **The access token expires while the form is open, and the customer taps Save.** The create request is sent once before the renewal and exactly once after, so no duplicate address. Test in Task 2.
2. **The list refetches while the customer has tapped a card but not committed.** The choice stays if that address is still deliverable; otherwise it falls back to the preselection. Test in Task 4 (`reconcileChoice`).
3. **The default address is deleted while it is the Cart's current address.** The optimistic cache flags the next address, the server's own pick, as the default, so the Cart shows it without waiting. Test in Task 6.
4. **A reverse-geocode answer arrives after the customer has moved the map again.** The answer is ignored, so the area card never describes the old spot. Test in Task 10.
5. **A lookup fails (429, 502 or 503) while the customer is mid-typing.** Typed values and errors are untouched, and Save stays enabled once there is a pin. Test in Task 10.

---

### Task 1: Native setup and the spike (gate)

**Files:**
- Modify: `package.json`, `package-lock.json` (install)
- Modify: `android/app/src/main/AndroidManifest.xml`
- Modify: `ios/JJsKitchen/Info.plist`
- Commit, already on disk: `docs/superpowers/specs/2026-11-01-addresses-design.md`, `docs/superpowers/plans/2026-11-10-saved-addresses.md`, `docs/design/Addresses.dc.html`, `docs/design/support.js`, `.eslintignore`
- Temporary, never committed: `src/spike/MapSpike.tsx`, and a render swap in `App.tsx`

**Interfaces:**
- Produces: the installed packages, the location permissions, the `com.google.android.geo.API_KEY` meta-data and the iOS usage string, which every later task relies on.

- [ ] **Step 1: Branch and commit the docs**

```bash
git checkout -b feature/addresses
git add docs/superpowers/specs/2026-11-01-addresses-design.md docs/superpowers/plans/2026-11-10-saved-addresses.md docs/design/Addresses.dc.html docs/design/support.js .eslintignore
git commit -m "docs(addresses): design spec, saved design and build plan"
```

- [ ] **Step 2: Install the three packages**

```bash
npm install --save-exact react-native-maps@1.29.11 @react-native-community/geolocation@3.4.0
npm install @tanstack/react-query@^5.107.1
```

Expected: `package.json` lists `"react-native-maps": "1.29.11"`, `"@react-native-community/geolocation": "3.4.0"` and `"@tanstack/react-query": "^5.107.1"`. Do not install `react-native-permissions`; the spec drops it.

- [ ] **Step 3: Android manifest**
  - Next to the existing `INTERNET` permission, add `<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />` and `<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />`.
  - Inside `<application>`, add `<meta-data android:name="com.google.android.geo.API_KEY" android:value="@string/GOOGLE_MAPS_API_KEY"/>`. react-native-config's `dotenv.gradle`, applied on line 3 of `android/app/build.gradle`, turns `.env` keys into string resources.

- [ ] **Step 4: iOS usage string.** In `Info.plist`, replace the empty `<string/>` after `NSLocationWhenInUseUsageDescription` with `<string>JJ's Kitchen uses your location to find your delivery address and check that we deliver there.</string>`.

- [ ] **Step 5: Temporary spike screen**
  - Create `src/spike/MapSpike.tsx`. It renders a full-screen `MapView` with `provider={PROVIDER_GOOGLE}` and `initialRegion` at `22.9931559, 72.5219789`, with both deltas `0.004`.
  - Its `onRegionChangeComplete={(region, details) => console.log('settled', region, details)}` logs every settle.
  - A button calls `PermissionsAndroid.requestMultiple([ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION])`, then `Geolocation.getCurrentPosition(p => console.log('fix', p.coords), e => console.log('gps error', e.code, e.message), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 })`.
  - In `App.tsx`, temporarily render `<MapSpike />` in place of `<RootNavigator />`.

- [ ] **Step 6: Run the spike on the owner's Android phone**
  - In one terminal run `npm run start:reset`; in a second, `npm run android`. The owner confirms three things:
    1. Map tiles with street names render. A grey grid showing only the Google logo means the key or its SHA-1 restriction is wrong: fix it in Google Cloud, not in code.
    2. After the permission prompt, a `fix` line logs within 10 s.
    3. Dragging the map logs `settled` with `isGesture: true`, while the initial render logs `isGesture: false` or no `details`.
  - **If react-native-maps fails to build or crashes on RN 0.86: STOP** and bring the options back to the owner. Do not choose a replacement library alone.

- [ ] **Step 7: Remove the spike and confirm the baseline**

```bash
rm -r src/spike
git checkout App.tsx
npx tsc --noEmit -p .
npx jest
```

Expected: `tsc` prints nothing; Jest reports 14 suites and 850 tests passing.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json android/app/src/main/AndroidManifest.xml ios/JJsKitchen/Info.plist
git commit -m "chore(addresses): add maps, geolocation and react-query; location permissions and maps key"
```

iOS needs `cd ios && pod install` on a Mac before its next build. That can't run on this Windows machine, so put it in the final report.

---

### Task 2: Session renewal

**Files:**
- Create: `src/lib/api/session.ts`
- Modify: `src/lib/api/api-client.ts`, `src/lib/api/endpoints.ts`, `src/types/api.types.ts`, `src/store/auth.store.ts`
- Test: `__tests__/api-client.test.ts` (create), `__tests__/auth-store.test.ts` (extend)

**Interfaces:**
- Produces:
  - `src/types/api.types.ts`: `export interface TokenPair { accessToken: string; refreshToken: string }`.
  - `src/lib/api/session.ts`:
    ```ts
    export interface SessionHandlers {
      getAccessToken(): string | null | undefined;
      getRefreshToken(): string | null | undefined;
      onRefreshed(tokens: TokenPair): void;
      onExpired(): void;
    }
    export function registerSession(handlers: SessionHandlers): void;
    /** The registered handlers. Until something registers, they read and write MMKV through lib/storage, and onExpired is clearAuthData (today's behaviour). */
    export function session(): SessionHandlers;
    ```
  - `ENDPOINTS.AUTH.REFRESH_TOKEN = '/user/auth/refresh-token'`. Replace the commented-out entry, whose path is wrong.
  - Three request-config flags, declared in `api-client.ts` with `declare module 'axios' { interface AxiosRequestConfig { … } }`:
    - `skipSession?: boolean`: never attach or renew;
    - `usesSession?: boolean`: set by the request interceptor when it attached the session token;
    - `sessionRetried?: boolean`.
  - `useAuthStore` gains `clearSession(): void`, the device-only sign-out. It calls `clearAuthData()`, `useProfileStore.getState().reset()` and `useNotificationSettingsStore.getState().reset()`, then `set({ isAuthenticated: false, user: null, accessToken: null, refreshToken: null, isFirstLaunch: false })`.
  - `logout()` becomes: try `authApi.logout()`; on failure, `console.warn`; finally `get().clearSession()`.
  - At module load, `auth.store.ts` calls `registerSession` once:
    - the getters read `useAuthStore.getState()`;
    - `onRefreshed` puts both tokens in state and writes them with `setAccessToken` and `setRefreshToken`;
    - `onExpired` calls `clearSession()`.

  The interceptor's behaviour. Its renewal and retry ordering is not fixed by the signatures, so it is spelled out here:

```
request interceptor:
  if !config.skipSession and no Authorization header and (token = session().getAccessToken()):
    set "Bearer <token>"; config.usesSession = true

response error interceptor (every rejection stays normalised as today: { ...error, message }):
  if status != 401 or !config.usesSession or config.skipSession: reject
  if response.data.data.code == 'ACCESS_TOKEN_EXPIRED' and !config.sessionRetried:
    try:   token = await renewOnce()
    catch: if the renewal failed WITH a response (refused), or there was no refresh token:
             session().onExpired(); reject the normalised original error
           else (no response: timeout, offline): reject the normalised renewal error; keep the session
    config.sessionRetried = true; set "Bearer <token>"; return apiClient(config)
  session().onExpired(); reject

renewOnce: one shared promise while a renewal runs (module-level `inFlight`, cleared in finally).
  POST ENDPOINTS.AUTH.REFRESH_TOKEN { refreshToken } with { skipSession: true };
  reply is ApiResponse<TokenPair>; call session().onRefreshed(reply.data) and resolve reply.data.accessToken.
```

- [ ] **Step 1: Write the failing client tests** in `__tests__/api-client.test.ts`

```ts
jest.mock('react-native-config', () => ({ __esModule: true, default: { API_URL: 'https://api.test/api' } }));
jest.mock('../src/lib/storage', () => ({
  getAccessToken: jest.fn(), getRefreshToken: jest.fn(),
  setAccessToken: jest.fn(), setRefreshToken: jest.fn(), clearAuthData: jest.fn(),
}));
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import apiClient from '../src/lib/api/api-client';
import { registerSession } from '../src/lib/api/session';

type Reply = { status: number; data?: unknown; network?: boolean };
const calls: InternalAxiosRequestConfig[] = [];
let route: (c: InternalAxiosRequestConfig) => Reply;
apiClient.defaults.adapter = async config => {
  calls.push(config);
  const r = route(config);
  if (r.network) throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  const response = { status: r.status, data: r.data, headers: {}, config, statusText: '' };
  if (r.status >= 400) throw new AxiosError('fail', 'ERR_BAD_REQUEST', config, null, response as never);
  return response;
};
const handlers = {
  getAccessToken: jest.fn(() => 'old'), getRefreshToken: jest.fn(() => 'r1'),
  onRefreshed: jest.fn(), onExpired: jest.fn(),
};
const REFRESH = '/user/auth/refresh-token';
const expired: Reply = { status: 401, data: { status: false, message: 'Access token has expired', data: { code: 'ACCESS_TOKEN_EXPIRED' } } };
const renewed: Reply = { status: 200, data: { status: true, message: 'Token refreshed successfully', data: { accessToken: 'new', refreshToken: 'r2' } } };
const byToken = (c: InternalAxiosRequestConfig): Reply =>
  c.url === REFRESH ? renewed : c.headers.Authorization === 'Bearer new' ? { status: 200, data: { ok: true } } : expired;
const count = (url: string) => calls.filter(c => c.url === url).length;

beforeEach(() => { calls.length = 0; jest.clearAllMocks(); registerSession(handlers); });

it('renews an expired token once and retries with the new one', async () => {
  route = byToken;
  await expect(apiClient.get('/user/address/all-addresses')).resolves.toMatchObject({ data: { ok: true } });
  expect(calls.map(c => c.url)).toEqual(['/user/address/all-addresses', REFRESH, '/user/address/all-addresses']);
  expect(JSON.parse(calls[1].data)).toEqual({ refreshToken: 'r1' });
  expect(handlers.onRefreshed).toHaveBeenCalledWith({ accessToken: 'new', refreshToken: 'r2' });
});

it('shares one renewal between requests that fail together', async () => {
  route = byToken;
  await Promise.all([apiClient.get('/a'), apiClient.get('/b'), apiClient.get('/c')]);
  expect(count(REFRESH)).toBe(1);
});

it('sends a POST once before the renewal and once after', async () => {   // Review Focus 1
  route = byToken;
  await apiClient.post('/user/address', { name: 'x' });
  expect(count('/user/address')).toBe(2);
});

it('never renews a request that brought its own Authorization', async () => {
  route = () => expired;
  await expect(apiClient.post('/user/auth/verify-otp', { otp: '1' }, { headers: { Authorization: 'Bearer pre' } }))
    .rejects.toMatchObject({ message: 'Access token has expired' });
  expect(count(REFRESH)).toBe(0);
  expect(handlers.onExpired).not.toHaveBeenCalled();
});

it('signs out when the renewal is refused', async () => {
  route = c => (c.url === REFRESH ? { status: 401, data: { message: 'Refresh token has been revoked' } } : expired);
  await expect(apiClient.get('/a')).rejects.toBeDefined();
  expect(handlers.onExpired).toHaveBeenCalledTimes(1);
});

it('keeps the session when the renewal gets no response', async () => {
  route = c => (c.url === REFRESH ? { status: 0, network: true } : expired);
  await expect(apiClient.get('/a')).rejects.toMatchObject({ message: 'Network Error' });
  expect(handlers.onExpired).not.toHaveBeenCalled();
});

it('does not renew a retried request a second time', async () => {
  route = c => (c.url === REFRESH ? renewed : expired);
  await expect(apiClient.get('/a')).rejects.toBeDefined();
  expect(count(REFRESH)).toBe(1);
  expect(handlers.onExpired).toHaveBeenCalledTimes(1);
});

it('signs out on any other 401 to a session request', async () => {
  route = () => ({ status: 401, data: { message: 'Invalid authorization token', data: { code: 'INVALID_TOKEN' } } });
  await expect(apiClient.get('/a')).rejects.toBeDefined();
  expect(count(REFRESH)).toBe(0);
  expect(handlers.onExpired).toHaveBeenCalledTimes(1);
});

it('signs out without calling the server when there is no refresh token', async () => {
  handlers.getRefreshToken.mockReturnValueOnce(undefined as never);
  route = () => expired;
  await expect(apiClient.get('/a')).rejects.toBeDefined();
  expect(count(REFRESH)).toBe(0);
  expect(handlers.onExpired).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx jest __tests__/api-client.test.ts`
Expected: FAIL, "Cannot find module '../src/lib/api/session'".

- [ ] **Step 3: Implement** `session.ts`, the `api-client.ts` interceptors per the algorithm above, the `REFRESH_TOKEN` endpoint and the `TokenPair` type.

- [ ] **Step 4: Run it and watch it pass**

Run: `npx jest __tests__/api-client.test.ts`
Expected: PASS, 9 tests.

- [ ] **Step 5: Extend `__tests__/auth-store.test.ts`**
  - Add the mock below, beside the file's existing `jest.mock` calls:

```ts
const mockRegistered: { current?: import('../src/lib/api/session').SessionHandlers } = {};
jest.mock('../src/lib/api/session', () => ({ registerSession: (h: never) => { mockRegistered.current = h; } }));
```

  - Add these tests:
    - `clearSession signs out on this device without calling the server`: from a signed-in state, `clearSession()` leaves `isAuthenticated` false and `user` null, and `storage.clearAuthData` has been called once. `authApi.logout` has not been called.
    - `registers handlers that read and replace the in-memory tokens`:
      - after `setAuth(verified())`, `mockRegistered.current!.getAccessToken()` is `'access'` and `getRefreshToken()` is `'refresh'`;
      - `onRefreshed({ accessToken: 'a2', refreshToken: 'r2' })` sets state `accessToken` to `'a2'`, and `storage.setAccessToken` and `storage.setRefreshToken` have been called with `'a2'` and `'r2'`;
      - `onExpired()` leaves `isAuthenticated` false.
  - The existing test `persists to storage on the next tick, not synchronously` must still pass unchanged.

- [ ] **Step 6: Implement** `clearSession`, the new `logout`, and the `registerSession` call in `auth.store.ts`.

- [ ] **Step 7: Run the suites**

Run: `npx jest __tests__/auth-store.test.ts __tests__/api-client.test.ts __tests__/auth-api.test.ts __tests__/src-structure.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/lib/api/session.ts src/lib/api/api-client.ts src/lib/api/endpoints.ts src/types/api.types.ts src/store/auth.store.ts __tests__/api-client.test.ts __tests__/auth-store.test.ts
git commit -m "feat(auth): renew expired access tokens once and retry"
```

---

### Task 3: Address and location API

**Files:**
- Create: `src/types/address.types.ts`, `src/lib/api/api-error.ts`, `src/lib/api/address/address-api.ts`, `src/lib/api/location/location-api.ts`, `test-utils/address-fixtures.ts`
- Modify: `src/types/api.types.ts`, `src/lib/api/endpoints.ts`
- Test: `__tests__/api-error.test.ts`, `__tests__/address-api.test.ts`, `__tests__/location-api.test.ts`

**Interfaces:**
- Produces, in `src/types/address.types.ts` (later tasks use these names):

```ts
export type AddressLabel = 'home' | 'work' | 'other';
export type LocationSource = 'gps' | 'map' | 'manual';
export type DeliveryStatus = 'deliverable' | 'out-of-zone' | 'no-pin';
export interface Coordinates { latitude: number; longitude: number }
export interface Address {
  id: number; label: AddressLabel; customLabel: string | null;
  name: string; contact: string;                 // contact: 10 digits as a string
  flat: string; floor: string | null; building: string | null; area: string | null; landmark: string | null;
  city: string; state: string; pinCode: string;  // pinCode: 6 digits as a string
  coordinates: Coordinates | null;               // null only for addresses saved before pins
  formattedAddress: string | null; placeId: string | null;
  locationSource: LocationSource; isDefault: boolean;
  isServiceable: boolean; distanceKm: number | null;
}
/** What the form saves, already cleaned. */
export interface AddressFields {
  label: AddressLabel; customLabel: string | null; name: string; contact: string;
  flat: string; floor: string | null; building: string; area: string; landmark: string | null;
  city: string; state: string; pinCode: string; coordinates: Coordinates;
  formattedAddress: string | null; placeId: string | null; locationSource: LocationSource;
}
/** A create body in app terms: an optional field is absent when empty. */
export interface NewAddress {
  label: AddressLabel; customLabel?: string; name: string; contact: string;
  flat: string; floor?: string; building: string; area: string; landmark?: string;
  city: string; state: string; pinCode: string; coordinates: Coordinates;
  formattedAddress?: string; placeId?: string; locationSource: LocationSource; isDefault: boolean;
}
/** An edit: only changed fields, null clears one, and the pin always travels. */
export interface AddressPatch {
  label?: AddressLabel; customLabel?: string | null; name?: string; contact?: string;
  flat?: string; floor?: string | null; building?: string | null; area?: string | null; landmark?: string | null;
  city?: string; state?: string; pinCode?: string; coordinates: Coordinates;
  formattedAddress?: string | null; placeId?: string | null; locationSource?: LocationSource;
}
export interface LookedUpPlace {
  formattedAddress: string | null; placeId: string | null; building: string | null; street: string | null;
  area: string | null; city: string | null; state: string | null; pinCode: string | null;
}
export interface LocationLookup { coordinates: Coordinates; isServiceable: boolean; distanceKm: number; address: LookedUpPlace | null }
export interface PlaceSuggestion { placeId: string; primaryText: string; secondaryText: string | null; distanceKm: number | null }
/** A search result handed to the form: the place's lookup, plus the name the customer tapped. */
export interface PickedPlace { lookup: LocationLookup; name: string }
export type CurrentAddress =
  | { kind: 'loading' } | { kind: 'unavailable' } | { kind: 'none' }
  | { kind: 'address'; address: Address; delivery: DeliveryStatus };
export type FormFieldKey =
  | 'flat' | 'floor' | 'building' | 'area' | 'landmark' | 'city' | 'state' | 'pinCode'
  | 'customLabel' | 'receiverName' | 'receiverPhone';
export type FieldErrors = Partial<Record<FormFieldKey, string>>;
```

- Produces, in `src/types/api.types.ts`:
  - Wire shapes exactly as section 10 of the backend guide: `AddressPayload` (`contact: string | number`), `CreateAddressBody`, `UpdateAddressBody` (latitude and longitude required, every other field optional, and nullable where the guide says so), `LookedUpAddressPayload`, `LocationLookupPayload` and `PlaceSuggestionPayload`.
  - Reuse `ProfileApiResponse<T>` as the envelope, and add one doc line saying the address and location endpoints share it.
- Produces, in `ENDPOINTS`:

```ts
ADDRESS: { LIST: '/user/address/all-addresses', CREATE: '/user/address', BY_ID: (id: number) => `/user/address/${id}` },
LOCATION: {
  REVERSE_GEOCODE: '/user/location/reverse-geocode',
  AUTOCOMPLETE: '/user/location/autocomplete',
  PLACE: (placeId: string) => `/user/location/place/${encodeURIComponent(placeId)}`,
},
```

- Produces, in `src/lib/api/api-error.ts` (works on the interceptor's `{ ...error, message }` rejections):

```ts
export const errorStatus = (error: unknown): number | undefined;
export const errorMessage = (error: unknown, fallback: string): string;
export const isRetryable = (error: unknown): boolean;          // no response, or status >= 500
export const validationErrors = (error: unknown): Record<string, string>; // 400 errors[] → { property: first constraint message }
```

- Produces, in `src/lib/api/address/address-api.ts`:

```ts
export const addressApi: {
  list(): Promise<Address[]>;                                // GET ADDRESS.LIST
  create(address: NewAddress): Promise<Address>;             // POST ADDRESS.CREATE (201)
  update(id: number, patch: AddressPatch): Promise<Address>; // PATCH ADDRESS.BY_ID(id)
  makeDefault(id: number): Promise<Address>;                 // PATCH ADDRESS.BY_ID(id) with { is_default: true }
  remove(id: number): Promise<void>;                         // DELETE ADDRESS.BY_ID(id)
};
/** A 400's errors[] mapped onto form fields. */
export const addressFieldErrors = (error: unknown): FieldErrors;
```

  `addressFieldErrors` maps `address_line1→flat`, `address_line2→area`, `floor`, `building`, `landmark`, `city`, `state`, `pin_code→pinCode`, `custom_label→customLabel`, `name→receiverName` and `contact→receiverPhone`, and drops any other property. `unwrap` refuses `success: false`, as `user-api.ts` does.
- Produces, in `src/lib/api/location/location-api.ts`:

```ts
export const locationApi: {
  reverseGeocode(at: Coordinates, signal?: AbortSignal): Promise<LocationLookup>;                    // params { latitude, longitude }
  autocomplete(input: string, sessionToken: string, signal?: AbortSignal): Promise<PlaceSuggestion[]>; // params { input, session_token }
  place(placeId: string, sessionToken?: string): Promise<LocationLookup>;                            // params { session_token }
};
```

- Produces the fixtures in `test-utils/address-fixtures.ts`, used by Tasks 3–10:
  - `home`: id 1, `label: 'home'`, name `'Aarav Shah'`, contact `'9820043310'`, flat `'351'`, building `'Maison Residency'`, area `'Navrangpura'`, city `'Ahmedabad'`, state `'Gujarat'`, pinCode `'380009'`, coordinates `{ latitude: 23.0365, longitude: 72.5611 }`, `isDefault: true`, `isServiceable: true`, `distanceKm: 1.89`; floor and landmark `null`.
  - `office`: `home` with id 2, `label: 'work'`, flat `'4th Floor'`, building `'Titanium Square'`, area `'Thaltej'`, pinCode `'380059'`, `isDefault: false`, `distanceKm: 3.4`.
  - `moms`: id 3, `label: 'other'`, customLabel `"Mom's Place"`, name `'Sunita Shah'`, contact `'9925011882'`, flat `'Flat 12B'`, building `'Silver Heights'`, area `'Bopal'`, `isDefault: false`, `isServiceable: false`, `distanceKm: 7.2`.
  - `unpinned`: id 4, coordinates `null`, `isServiceable: false`, `distanceKm: null`, `isDefault: false`.
  - `owner`: `{ name: 'Aarav Shah', phone: '9820043310', phoneUsable: true }`.
  - `lookupAt(at: Coordinates, address?: Partial<LookedUpPlace> | null): LocationLookup`: serviceable, `distanceKm` 1.9, and a full Navrangpura address unless overridden.

- [ ] **Step 1: Write the failing tests**
  - `api-error.test.ts`:
    - `errorStatus({ response: { status: 429 } })` is 429, and `errorStatus(new Error('x'))` is `undefined`.
    - `errorMessage({ message: 'Too many address lookups. Please wait a moment and try again.' }, 'x')` returns that message, and `errorMessage({}, 'Fallback')` is `'Fallback'`.
    - `isRetryable` is true for `{}` and for status 503, and false for 422, 429 and 404.
    - `validationErrors({ response: { status: 400, data: { errors: [{ property: 'latitude', constraints: { isDefined: 'Latitude is required: pin the address on the map' } }] } } })` equals `{ latitude: 'Latitude is required: pin the address on the map' }`, and a 422 gives `{}`.
  - `address-api.test.ts`, mocking `api-client` the way `user-api.test.ts` does, with `get`, `post`, `patch` and `delete`:
    - `maps the list from the wire`:
      - one wire address with `contact: 9876543210` (a number) and one with `'9925011882'` give `contact` `'9876543210'` and `'9925011882'`;
      - `pin_code: 380009` gives `'380009'`, `address_line1` gives `flat` and `address_line2` gives `area`;
      - `custom_label` gives `customLabel`, and `latitude` + `longitude` give `coordinates`;
      - `latitude: null` gives `coordinates: null`;
      - `is_serviceable`, `distance_km` and `is_default` carry over.
    - `refuses success: false`: rejects with the server's message.
    - `create sends numbers and leaves out what is absent`:
      - `create({ ...fields, isDefault: true })` with no floor, landmark or customLabel calls `post('/user/address', body)`;
      - `body` equals the exact snake_case object with `contact: 9820043310`, `pin_code: 380009`, both coordinates and `is_default: true`;
      - `'floor' in body`, `'landmark' in body` and `'custom_label' in body` are all false.
    - `create without isDefault sends no is_default`.
    - `update sends snake_case, null to clear, and both coordinates`: `update(10, { floor: null, customLabel: null, coordinates })` calls `patch('/user/address/10', { floor: null, custom_label: null, latitude: 23.0365, longitude: 72.5611 })`.
    - `makeDefault patches only is_default`: calls `patch('/user/address/10', { is_default: true })`.
    - `remove deletes by id`: calls `delete('/user/address/10')`.
    - `addressFieldErrors maps wire properties to form fields`: errors on `address_line1`, `contact` and `latitude` give `{ flat: …, receiverPhone: … }`, with no latitude.
  - `location-api.test.ts`:
    - `reverseGeocode` calls `get('/user/location/reverse-geocode', { params: { latitude: 23.0365, longitude: 72.5611 }, signal })` and maps `address.pin_code: 380009` to `'380009'`. `address: null` stays `null`.
    - `autocomplete` passes `{ params: { input: 'shanti apart', session_token: 'tok' }, signal }`, maps `primary_text`, `secondary_text` and `distance_km`, and keeps `distance_km: null`.
    - `place('ChIJ:x', 'tok')` calls `get('/user/location/place/ChIJ%3Ax', { params: { session_token: 'tok' } })`.
- [ ] **Step 2: Run them and watch them fail**: `npx jest __tests__/api-error.test.ts __tests__/address-api.test.ts __tests__/location-api.test.ts` FAILs with modules not found.
- [ ] **Step 3: Implement** the types, endpoints, fixtures and the three modules. `fromWire` mappers stay private to each API module.
- [ ] **Step 4: Run them and watch them pass.** Same command; expected PASS. Then `npx jest __tests__/src-structure.test.ts` also passes.
- [ ] **Step 5: Commit**

```bash
git add src/types/address.types.ts src/types/api.types.ts src/lib/api test-utils __tests__/api-error.test.ts __tests__/address-api.test.ts __tests__/location-api.test.ts
git commit -m "feat(addresses): address and location API modules"
```

---

### Task 4: Address formatting, current-address rules and save bodies

**Files:**
- Create: `src/lib/address-format.ts`
- Test: `__tests__/address-format.test.ts`

**Interfaces:**
- Consumes: Task 3's types and fixtures.
- Produces:

```ts
export const addressTitle = (a: Pick<Address, 'label' | 'customLabel'>): string;
export const addressLine = (a: Address): string;
export const deliveryStatusOf = (a: Pick<Address, 'isServiceable' | 'distanceKm'>): DeliveryStatus;
export const formatDistance = (km: number): string;            // one decimal, at least 0.1: "1.9 km"
export const formatPhone = (digits: string): string;           // "+91 98200 43310"
export const isUsableOwnPhone = (countryCode: string, phone: string): boolean;
export const receiverLine = (a: Address, ownPhone: string): string | null;
export const currentAddressOf = (list: Address[] | undefined, status: 'pending' | 'error' | 'success'): CurrentAddress;
export const preselectedId = (list: Address[]): number | null;  // the default, only when deliverable
export const reconcileChoice = (chosenId: number | null, list: Address[]): number | null;
export const homeHeaderCopy = (c: CurrentAddress): { caption: string; line: string; tone: 'normal' | 'alert' | 'quiet' };
export const menuBarCopy = (c: CurrentAddress, etaMinutes: number): { line: string; tone: 'normal' | 'alert' };
export const checkoutBlocker = (c: CurrentAddress): string | null;
export const toNewAddress = (fields: AddressFields, isDefault: boolean): NewAddress;
export const buildAddressPatch = (original: Address, fields: AddressFields): AddressPatch;
```

- [ ] **Step 1: Write the failing tests**, one `it` per bullet, with these exact expectations:
  - **`addressTitle`:** `home` gives `'Home'` and `work` gives `'Office'`. `other` with `"Mom's Place"` gives `"Mom's Place"`. `other` with `null` or `''` gives `'Other'`.
  - **`addressLine`:**
    - `home` gives `'351, Maison Residency, Navrangpura, Ahmedabad 380009'`;
    - with `floor: '3rd'` it gives `'351, 3rd floor, Maison Residency, Navrangpura, Ahmedabad 380009'`;
    - `floor: 'Ground floor'` is not doubled (`'351, Ground floor, …'`);
    - with building and area `null` it gives `'351, Ahmedabad 380009'`.
  - **`deliveryStatusOf`:** (true, 1.89) is `'deliverable'`, (false, 7.2) `'out-of-zone'`, (false, null) `'no-pin'`.
  - **`formatDistance`:** 1.89 gives `'1.9 km'`, 7.2 gives `'7.2 km'`, 0.04 gives `'0.1 km'`.
  - **`formatPhone('9820043310')`** gives `'+91 98200 43310'`.
  - **`isUsableOwnPhone`:** `('+91', '9820043310')` is true; `('+91', '12345')` and `('+1', '9820043310')` are false.
  - **`receiverLine`:** `receiverLine(moms, '9820043310')` gives `'Sunita Shah · +91 99250 11882'`, and `receiverLine(home, '9820043310')` gives `null`.
  - **`currentAddressOf`:**
    - `(undefined, 'pending')` gives `{ kind: 'loading' }`, and `(undefined, 'error')` gives `{ kind: 'unavailable' }`;
    - `([], 'success')` gives `{ kind: 'none' }`;
    - `([office, { ...home, isDefault: true }], 'success')` returns home with `delivery: 'deliverable'`;
    - a list with nothing flagged returns its first item;
    - `([{ ...moms, isDefault: true }], 'error')` returns moms with `delivery: 'out-of-zone'`, because a stale list beats an error.
  - **`preselectedId`:** `[home, office]` gives 1; `[{ ...moms, isDefault: true }, office]` gives `null`; `[]` gives `null`.
  - **`reconcileChoice` (Review Focus 2):**
    - `(2, [home, office])` gives 2;
    - `(2, [home])` gives 1;
    - `(2, [home, { ...office, isServiceable: false, distanceKm: 9 }])` gives 1;
    - `(null, [home, office])` gives 1.
  - **`homeHeaderCopy`:**
    - home gives `{ caption: 'Deliver to · Home', line: '351, Maison Residency, Navrangpura, Ahmedabad 380009', tone: 'normal' }`;
    - an out-of-zone moms gives `{ caption: 'Not delivering here', line: "Mom's Place · Flat 12B, Silver Heights, Bopal, Ahmedabad 380009", tone: 'alert' }`, and an unpinned address gives the same shape;
    - `none` gives `{ caption: 'Deliver to', line: 'Add delivery address', tone: 'normal' }`;
    - `loading` gives `{ caption: 'Deliver to', line: 'Finding your address…', tone: 'quiet' }`;
    - `unavailable` gives `{ caption: 'Deliver to', line: 'Choose delivery address', tone: 'normal' }`.
  - **`menuBarCopy(…, 30)`:**
    - home gives `{ line: 'Delivery to Home · 30 min', tone: 'normal' }`;
    - an out-of-zone moms gives `{ line: "Not delivering to Mom's Place", tone: 'alert' }`;
    - `none` gives `'Add delivery address'`, `loading` gives `'Finding your address…'`, and `unavailable` gives `'Choose delivery address'`, each with tone `'normal'`.
  - **`checkoutBlocker`:**
    - deliverable gives `null`;
    - out-of-zone gives `'Choose a deliverable address'`, and no-pin gives `'Pin your address to continue'`;
    - none gives `'Add an address to continue'`, loading gives `'Finding your address…'`, and unavailable gives `'Choose an address to continue'`.
  - **`toNewAddress`:**
    - fields with `floor`, `landmark`, `customLabel` and `formattedAddress` all `null` give a result where `'floor' in r`, `'landmark' in r`, `'customLabel' in r` and `'formattedAddress' in r` are all false;
    - `other` with `"Mom's Place"` keeps `customLabel`;
    - `home` with `customLabel: 'x'` drops it;
    - `isDefault` passes through.
  - **`buildAddressPatch`:** build a `fields` value for `home` (`fieldsOf(home)` helper in the test file), then check:
    - unchanged fields give exactly `{ coordinates: home.coordinates }`;
    - setting `floor` from `'3rd'` to `null` sends `floor: null`, and a new landmark sends the landmark;
    - moms changed from `other` to `home` gives `{ label: 'home', coordinates }` with no `customLabel` key;
    - moms with customLabel `"Ma's"` sends `customLabel: "Ma's"`, and moms with customLabel `null` sends `customLabel: null`;
    - home changed to `other` with customLabel `null` gives `{ label: 'other', coordinates }`;
    - changed name and contact are sent;
    - the result never has an `id`, `isDefault`, `isServiceable` or `distanceKm` key.
- [ ] **Step 2: Run it and watch it fail**: `npx jest __tests__/address-format.test.ts` FAILs with the module not found.
- [ ] **Step 3: Implement `src/lib/address-format.ts`.** It imports only `src/types/`. A missing value (`null` or `''`) is equal to another missing value when comparing.
- [ ] **Step 4: Run it and watch it pass.** Same command; expected PASS.
- [ ] **Step 5: Commit**

```bash
git add src/lib/address-format.ts __tests__/address-format.test.ts
git commit -m "feat(addresses): address formatting, current-address rules and save bodies"
```

---

### Task 5: Field limits and validation

**Files:**
- Create: `src/constants/address-fields.ts`, `src/lib/address-validation.ts`
- Test: `__tests__/address-validation.test.ts`

**Interfaces:**
- Produces:

```ts
// src/constants/address-fields.ts — the spec's validation table
export const TEXT_LIMITS = {
  flat:         { min: 1, max: 100, server: 255 },
  floor:        { min: 0, max: 20,  server: 50 },
  building:     { min: 1, max: 150, server: 255 },
  area:         { min: 2, max: 255, server: 255 },
  landmark:     { min: 0, max: 100, server: 255 },
  city:         { min: 2, max: 60,  server: 255 },
  state:        { min: 2, max: 60,  server: 255 },
  customLabel:  { min: 0, max: 30,  server: 50 },
  receiverName: { min: 2, max: 50,  server: 255 },
} as const;
export type TextLimitKey = keyof typeof TEXT_LIMITS;
export const PHONE_DIGITS = 10;
export const PIN_CODE_DIGITS = 6;
export const SEARCH_MIN_CHARS = 3;
export const SEARCH_MAX_CHARS = 200;

// src/lib/address-validation.ts
export interface AddressFormValues {
  flat: string; floor: string; building: string; area: string; landmark: string;
  city: string; state: string; pinCode: string; customLabel: string;
  receiverName: string; receiverPhone: string; label: AddressLabel; contactOn: boolean;
}
export interface ValidationContext {
  show: { city: boolean; state: boolean; pinCode: boolean };
  /** An edit's saved values: an unchanged saved value is accepted even if longer than today's limit. */
  saved?: Partial<Record<FormFieldKey, string>>;
}
export const FIELD_MESSAGES: {
  flat: 'Enter your flat or house number'; building: 'Enter your building or apartment name';
  area: 'Enter your area or street'; city: 'Enter your city'; state: 'Enter your state';
  pinCode: 'Enter a valid 6-digit PIN code'; receiverName: "Enter the receiver's name";
  receiverPhone: 'Enter a valid 10-digit mobile number';
};
export const cleanText = (value: string): string;      // trim, collapse whitespace runs to one space
export const cleanPhone = (value: string): string;     // digits only; drop a leading 91 from 12 digits or a leading 0 from 11; at most 10
export const cleanPinCode = (value: string): string;   // digits only; at most 6
export const inputLimit = (field: TextLimitKey, saved?: string | null): number; // max(app max, saved length), capped at the server limit
export const validateField = (field: FormFieldKey, values: AddressFormValues, ctx: ValidationContext): string | null;
export const validateAddressForm = (values: AddressFormValues, ctx: ValidationContext): FieldErrors;
```

The rules. The character classes are fixed here because "letters in any script" rules out A–Z checks:
- **Required:**
  - flat, building and area always;
  - city, state and pinCode only when `ctx.show` says so;
  - receiverName and receiverPhone only when `contactOn` is true.
  - floor, landmark and customLabel are never required.
- **Too short, or empty once cleaned:** the field's `FIELD_MESSAGES` entry.
- **Too long:** `Keep this under ${max} characters`, unless `ctx.saved?.[field] === values[field]`.
- **Flat, building and area need a letter or digit:** the text must match `/[^\s!-\/:-@[-`{-~]/`, meaning at least one character that isn't whitespace or ASCII punctuation. Otherwise, the field's message.
- **City, state and receiverName take no digits:** text matching `/[0-9०-९૦-૯]/` (ASCII, Devanagari or Gujarati digits) gets the field's message.
- **PIN code:** must match `/^[1-9][0-9]{5}$/`. **Receiver's phone:** must match `/^[6-9][0-9]{9}$/`.

- [ ] **Step 1: Write the failing tests**
  - **Required fields:** each of flat, building and area, when empty, gets its exact message; `'   '` counts as empty.
  - **Flat characters:** `'-'` gets the flat message, while `'12B'` and `'ફ્લેટ ૧૨'` are valid.
  - **Building and area:** building `'શાંતિ એપાર્ટમેન્ટ'` is valid; area `'A'` gets the area message.
  - **City:**
    - `'Ahmedabad'` and `'અમદાવાદ'` are valid;
    - `'Ahmedabad 2'` gets `'Enter your city'`;
    - an empty city with `show.city` false gives no error.
  - **PIN code:** `'038000'` gets the PIN message, `'380009'` is valid, and an empty PIN with `show.pinCode` false gives no error.
  - **Receiver with the toggle off:** an empty name and phone give no errors.
  - **Receiver with the toggle on:**
    - name `'A'` and name `'R2D2'` each get the name message;
    - phone `'5820043310'` gets the phone message;
    - phone `'9820043310'` is valid.
  - **Length:**
    - flat `'x'.repeat(101)` gets `'Keep this under 100 characters'`;
    - customLabel `'x'.repeat(31)` gets `'Keep this under 30 characters'`;
    - landmark `'x'.repeat(101)` gets `'Keep this under 100 characters'`.
  - **Old saved values:** a 140-character saved flat that is unchanged gives no error; the same value shortened to 139 characters gets the error.
  - **Clean-up:**
    - `cleanText('  Shanti   Apartments ')` is `'Shanti Apartments'`;
    - `cleanPhone` turns `'+91 98200 43310'`, `'098200 43310'` and `'98200-43310'` into `'9820043310'`, and keeps `'9820'` as `'9820'`;
    - `cleanPinCode('380 009')` is `'380009'`.
  - **`inputLimit`:** `('flat')` is 100, `('flat', 'x'.repeat(140))` is 140, and `('floor', 'x'.repeat(80))` is 50.
  - **The whole form:** `validateAddressForm` returns only the failing fields, with an exact `toEqual`.
- [ ] **Step 2: Run it and watch it fail**: `npx jest __tests__/address-validation.test.ts` FAILs.
- [ ] **Step 3: Implement both files.** The constants file imports nothing.
- [ ] **Step 4: Run it and watch it pass.** Then `npx jest __tests__/src-structure.test.ts` also passes.
- [ ] **Step 5: Commit**

```bash
git add src/constants/address-fields.ts src/lib/address-validation.ts __tests__/address-validation.test.ts
git commit -m "feat(addresses): field limits and validation"
```

---

### Task 6: Server state (TanStack Query)

**Files:**
- Create: `src/lib/query-client.ts`, `src/lib/address-mutations.ts`, `src/hooks/use-addresses.ts`, `src/hooks/use-current-address.ts`, `src/components/providers/QueryProvider.tsx`
- Modify: `src/lib/storage.ts`, `src/components/providers/AppProviders.tsx`, `src/store/auth.store.ts`
- Test: `__tests__/address-mutations.test.ts`, `__tests__/query-client.test.ts`, `__tests__/auth-store.test.ts` (extend)

**Interfaces:**
- Consumes: `addressApi` (Task 3), and `errorMessage` and `isRetryable` (Task 3).
- Produces:

```ts
// src/lib/storage.ts
StorageKeys.ADDRESSES = 'addresses';
export const getCachedAddresses = (): Address[] | undefined;
export const setCachedAddresses = (list: Address[]): void;
// clearAuthData() also removes StorageKeys.ADDRESSES

// src/lib/query-client.ts
declare module '@tanstack/react-query' { interface Register { mutationMeta: { errorTitle?: string } } }
export const shouldRetryQuery = (failureCount: number, error: unknown): boolean; // failureCount < 2 && isRetryable(error)
export const registerMutationErrorNotifier = (notify: ((title: string, message: string) => void) | null): void;
/** queries: retry shouldRetryQuery, staleTime 30_000; mutations: retry false.
 *  MutationCache onError: if mutation.meta?.errorTitle, notify(title, errorMessage(error, 'Please try again.')).
 *  focusManager follows AppState ('active' = focused), wired once at module load. */
export const queryClient: QueryClient;

// src/lib/address-mutations.ts
export const ADDRESSES_KEY: readonly ['addresses'];
export interface ListSnapshot { previous: Address[] | undefined }
export const fetchAddresses: () => Promise<Address[]>;   // addressApi.list(), then setCachedAddresses
export const addressListQuery: () => ...;  // queryOptions({ queryKey: ADDRESSES_KEY, queryFn: fetchAddresses, initialData: getCachedAddresses, initialDataUpdatedAt: 0 })
export const withDefault: (list: Address[], id: number) => Address[];     // only id flagged, moved first
export const withoutAddress: (list: Address[], id: number) => Address[];  // removed; a removed default passes to the first remaining
export const withSaved: (list: Address[], saved: Address) => Address[];   // replace in place; a new default goes first (others unflagged), a new non-default goes right after the default
export const makeDefaultOptions: (c: QueryClient) => MutationOptions<Address, unknown, number, ListSnapshot>;      // meta.errorTitle "Couldn't change your delivery address"
export const removeAddressOptions: (c: QueryClient) => MutationOptions<void, unknown, number, ListSnapshot>;       // meta.errorTitle "Couldn't delete the address"
export const createAddressOptions: (c: QueryClient) => MutationOptions<Address, unknown, NewAddress>;
export const updateAddressOptions: (c: QueryClient) => MutationOptions<Address, unknown, { id: number; patch: AddressPatch }>;

// src/hooks/use-addresses.ts
export const useAddresses = () => useQuery(addressListQuery());
export const useAddressMutations = (): { makeDefault; remove; create; update };  // useMutation(xOptions(useQueryClient()))

// src/hooks/use-current-address.ts
export const useCurrentAddress = (): { current: CurrentAddress; refetch: () => void };   // currentAddressOf(data, status)
```

How the mutations behave:
- **Make default and remove are optimistic.**
  - `onMutate` calls `cancelQueries({ queryKey: ADDRESSES_KEY })`, takes the snapshot, writes the transformed list and returns `{ previous }`.
  - `onError` restores `previous`.
  - `onSettled` invalidates the list.
- **Create and update are not optimistic.**
  - `onSuccess` writes `withSaved(list, saved)` into the cache.
  - `onSettled` invalidates the list, so a save that failed with no response still refetches.
- **`QueryProvider`** renders `QueryClientProvider client={queryClient}`. It registers the notifier once, pointing at `useAppToast().error`, and reads the latest toast through a ref so it doesn't re-register on every render. It unregisters on unmount.
- **`AppProviders`** wraps the inner `<View>` in `<QueryProvider>`, inside `HeroUINativeProvider`, because the toast needs HeroUI.
- **`clearSession()`** also calls `queryClient.clear()`.

- [ ] **Step 1: Write the failing tests**
  - **`query-client.test.ts`:**
    - `shouldRetryQuery(0, {})` and `shouldRetryQuery(1, { response: { status: 502 } })` are true;
    - `shouldRetryQuery(2, {})` and `shouldRetryQuery(0, { response: { status: 404 } })` are false.
  - **`address-mutations.test.ts`:** mock `../src/lib/api/address/address-api` and `../src/lib/storage`, and use a fresh `new QueryClient()` per test.
    - `withDefault([home, office, moms], 3)`:
      - gives ids `[3, 1, 2]`;
      - only id 3 has `isDefault: true`.
    - `withoutAddress([home, office, moms], 1)` (Review Focus 3):
      - gives ids `[2, 3]`, with id 2 now `isDefault: true`;
      - removing a non-default leaves the default alone.
    - `withSaved`:
      - replacing office keeps its position;
      - a new default goes first and unflags home;
      - a new non-default lands at index 1;
      - saving into `[]` gives `[saved]`.
    - `make default flips the cache at once and rolls back on failure`:
      - seed `[home, office]`, and give `addressApi.makeDefault` a deferred promise;
      - call `new MutationObserver(client, makeDefaultOptions(client)).mutate(2).catch(() => {})`, then flush pending promises with `await new Promise(r => setTimeout(r, 0))`: the cache's first item is office with `isDefault: true`;
      - reject the deferred promise and flush the same way: the cache equals `[home, office]` again.
    - `delete removes at once and restores on failure`: seed `[home, office]`, then `mutate(1)`. The cache becomes `[office]`, with office flagged as the default. After rejection it is `[home, office]`.
    - `create writes the server's copy into the cache`: seed `[home]`. `create` resolves `{ ...office, isDefault: true }`. The cache becomes `[office (default), home (not default)]`.
    - `fetchAddresses caches the list for the next launch`: `setCachedAddresses` is called with the mapped list.
    - `the list query starts from the cached list, marked stale`: `addressListQuery().initialDataUpdatedAt` is 0, and its `initialData()` returns the mocked cache.
  - **`auth-store.test.ts`:** add `jest.mock('../src/lib/query-client', () => ({ queryClient: { clear: jest.fn() } }))`. `clearSession` and `logout` each call `queryClient.clear` once.
- [ ] **Step 2: Run them and watch them fail**: `npx jest __tests__/address-mutations.test.ts __tests__/query-client.test.ts __tests__/auth-store.test.ts` FAILs.
- [ ] **Step 3: Implement** the files listed above.
- [ ] **Step 4: Run them and watch them pass.** Then `npx jest` (everything) and `npx tsc --noEmit -p .` pass.
- [ ] **Step 5: Commit**

```bash
git add src/lib/query-client.ts src/lib/address-mutations.ts src/lib/storage.ts src/hooks/use-addresses.ts src/hooks/use-current-address.ts src/components/providers src/store/auth.store.ts __tests__/address-mutations.test.ts __tests__/query-client.test.ts __tests__/auth-store.test.ts
git commit -m "feat(addresses): TanStack Query, cached address list and optimistic mutations"
```

---

### Task 7: Shared UI, tokens and navigation groundwork

**Files:**
- Move (`git mv`): `src/components/pages/profile/components/ConfirmDialog.tsx` and `PillButton.tsx` to `src/components/custom/`. Update their imports in `AvatarSheet.tsx`, `LogoutDialog.tsx`, `ProfileHeader.tsx`, `edit-profile/EditProfileScreen.tsx` and `settings/SettingsScreen.tsx`; inside the moved `ConfirmDialog`, `./PillButton` stays correct.
- Modify: `src/components/ui/Text.tsx`, `src/components/ui/TextField.tsx`, `src/global.css`, `src/types/navigation.types.ts`
- Create: `src/hooks/use-route-toast.ts`

**Interfaces:**
- Produces:
  - **`Text`:** a new tone `info`, which maps to `text-info`.
  - **`TextField`:** add `'autoCorrect' | 'autoFocus'` to its `Pick<TextInputProps, …>` list.
  - **`global.css`:**
    - in the semantic layer beside `--tile-sand` and `--tile-chili`, add `--tile-pool: var(--pool-50); /* location tiles, the Office tile */` and `--tile-wheat: var(--wheat-25); /* the Other address tile */`;
    - beside `--color-tile-sand`, add `--color-tile-pool: var(--tile-pool);` and `--color-tile-wheat: var(--tile-wheat);`.
    - No new hex value.
  - **`navigation.types.ts`:**

```ts
import type { Coordinates, PickedPlace } from './address.types';
export type AddressesOrigin = 'home' | 'menu' | 'cart' | 'profile';
export type FormStart =
  | { kind: 'device' } | { kind: 'fallback' }
  | { kind: 'fix'; at: Coordinates; approximate: boolean };
// MainTabParamList:  Home: { toast?: string } | undefined;  Menu: { toast?: string } | undefined;
// MainStackParamList:
//   Cart: { toast?: string } | undefined;
//   Addresses: { from: AddressesOrigin; toast?: string };
//   AddressForm: { addressId?: number; start?: FormStart; picked?: PickedPlace } | undefined;
//   LocationSearch: { returnTo: 'list' | 'form' };
```

  - **`src/hooks/use-route-toast.ts`:**

```ts
/** Shows this route's `toast` param once, then clears it (the ProfileMain pattern). */
export const useRouteToast = (show: (message: string) => void): void;
/** Sets `toast` on the previous route in this stack and goes back. */
export const useGoBackWithToast = (): ((message: string) => void);
```

  `useGoBackWithToast` reads `navigation.getState()`, takes `routes[index - 1]`, dispatches `{ ...CommonActions.setParams({ toast }), source: previous.key }`, then calls `goBack()`.

- [ ] **Step 1: Make the moves and edits above.**
- [ ] **Step 2: Verify**

Run: `npx jest && npx tsc --noEmit -p . && npm run lint`
Expected: every suite passes, including `design-tokens`, `global-css-contract` and `src-structure`, with no type or lint errors. Grep for the old imports: `grep -rn "profile/components/\(ConfirmDialog\|PillButton\)\|components/PillButton'\|/ConfirmDialog'" src` lists only `src/components/custom/` imports.

- [ ] **Step 3: Commit**

```bash
git add -A src/components src/global.css src/types/navigation.types.ts src/hooks/use-route-toast.ts
git commit -m "refactor(ui): share ConfirmDialog and PillButton; tile-pool, tile-wheat and info tone; address routes and toast params"
```

---

### Task 8: Device location and the permission sheet

**Files:**
- Create: `src/constants/map.ts`, `src/lib/location-permission.ts`, `src/hooks/use-device-location.ts`, `src/components/pages/addresses/components/LocationPermissionSheet.tsx`, `src/components/pages/addresses/hooks/use-location-flow.ts`
- Test: `__tests__/location-permission.test.ts`

**Interfaces:**
- Produces:

```ts
// src/constants/map.ts
export const FALLBACK_CENTER = { latitude: 22.9931559, longitude: 72.5219789 } as const;  // the kitchen
export const STREET_DELTA = 0.004;
export const MAP_HEIGHT = 280;
export const LOOKUP_SETTLE_MS = 400;
export const LOOKUP_MIN_MOVE_M = 10;
export const SEARCH_DEBOUNCE_MS = 300;
export const GPS_TIMEOUT_MS = 10_000;
export const GPS_MAX_AGE_MS = 60_000;

// src/lib/location-permission.ts
export type AndroidPermissionResult = 'granted' | 'denied' | 'never_ask_again';
export interface PermissionState { granted: boolean; approximate: boolean; blocked: boolean }
export const fromAndroidResults = (fine: AndroidPermissionResult, coarse: AndroidPermissionResult): PermissionState;
export type PositionFailure = 'denied' | 'services-off' | 'timeout' | 'failed';
export const fromPositionError = (code: number): PositionFailure;   // 1 denied, 2 services-off, 3 timeout, other failed

// src/hooks/use-device-location.ts
export interface Fix { at: Coordinates; approximate: boolean }
export type LocationOutcome =
  | { kind: 'fix'; fix: Fix } | { kind: 'ask' } | { kind: 'blocked' }
  | { kind: 'services-off' } | { kind: 'denied' } | { kind: 'failed' };
export const useDeviceLocation = (): {
  locate(): Promise<LocationOutcome>;            // no prompt: a fix if allowed, else 'ask' or 'blocked'
  requestAndLocate(): Promise<LocationOutcome>;  // the system prompt, then a fix
  openAppSettings(): void;                       // Linking.openSettings()
  openLocationSettings(): void;                  // Android: Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS'); iOS: openSettings
};

// src/components/pages/addresses/hooks/use-location-flow.ts
export type SheetVariant = 'ask' | 'blocked' | 'services-off';
export interface LocationFlow {
  start(): void;
  sheet: { variant: SheetVariant; isBusy: boolean; onPrimary(): void; onManual(): void; onClose(): void } | null;
}
export const useLocationFlow = (handlers: { onFix(fix: Fix): void; onManual(): void }): LocationFlow;
```

How location behaves:
- **Setup:** at module load, call `Geolocation.setRNConfiguration({ skipPermissionRequests: true, locationProvider: 'auto' })`.
- **Getting a fix:** `getCurrentPosition` with `{ enableHighAccuracy: true, timeout: GPS_TIMEOUT_MS, maximumAge: GPS_MAX_AGE_MS }`. On `'timeout'`, retry once with `enableHighAccuracy: false`. Then:
  - `'services-off'` → `{ kind: 'services-off' }`;
  - `'denied'` → `{ kind: 'ask' }`;
  - anything else → `{ kind: 'failed' }`.
- **`locate()` on Android:** `PermissionsAndroid.check` for fine and coarse.
  - Neither granted → `'blocked'` if a request in this session already returned `never_ask_again` (a module-level flag), else `'ask'`.
  - Otherwise a fix, with `approximate` true when only coarse is granted.
- **`requestAndLocate()` on Android:** `requestMultiple`, then `fromAndroidResults`.
  - Blocked → set the flag and return `'blocked'`.
  - Not granted → `'denied'`.
  - Granted → a fix.
- **On iOS:** `locate()` goes straight to a fix. `requestAndLocate()` calls `Geolocation.requestAuthorization(success, error)`: success → a fix; error → `'blocked'`.
- **`start()`:** calls `locate()`.
  - A fix → `onFix`.
  - `ask`, `blocked` or `services-off` → opens that sheet.
  - `failed` → `useAppToast().warning("We couldn't find your location", 'Move the map to your exact spot.')`, then `onManual()`.
- **The sheet's primary button:**
  - On `ask`: mark busy, then `requestAndLocate()`.
    - A fix closes the sheet and calls `onFix`.
    - `blocked` or `services-off` switches the sheet to that variant.
    - `denied` just closes it.
    - `failed` closes it and behaves as in `start()`.
  - On `blocked`: `openAppSettings()`, then close.
  - On `services-off`: `openLocationSettings()`, then close.
- **"Enter address manually"** closes the sheet and calls `onManual`.

**`LocationPermissionSheet`** takes props `{ variant, isBusy, onPrimary, onManual, onClose }`. Its shell follows `src/components/pages/cart/components/OffersSheet.tsx`: a transparent `Modal` with `statusBarTranslucent` and `navigationBarTranslucent`, a `bg-scrim` backdrop that calls `onClose`, and a `bg-surface rounded-t-sheet` sheet with a grabber. Inside:
- a 72 px round `bg-tile-pool` well holding `Icon icon={LocateFixed} className="text-info" size={34}`;
- a pulsing ring behind the icon, `bg-info/25`, scaling from 0.5 to 2.4 while fading out, in a `withRepeat` loop of about 2 s;
- title `Text variant="h2" weight="700"`, then the body `Text variant="body" tone="ink-soft"`, both centred;
- a full-width primary button `h-14 rounded-lg bg-info` with an `on-ember` 800 label (a spinner while busy), then a text button "Enter address manually" in `label` 700.

| variant | title | body | primary |
|---|---|---|---|
| `ask` | Turn on location? | JJ's Kitchen needs your location to detect your address automatically and deliver accurately. | Allow location access |
| `blocked` | Location is off for JJ's Kitchen | Allow location for JJ's Kitchen in your phone's settings, then come back. | Open settings |
| `services-off` | Your phone's location is off | Turn on your phone's location so we can find your address. | Turn on location |

- [ ] **Step 1: Write the failing test** `__tests__/location-permission.test.ts`:
  - `fromAndroidResults`:
    - `('granted', 'granted')` gives `{ granted: true, approximate: false, blocked: false }`;
    - `('denied', 'granted')` gives `{ granted: true, approximate: true, blocked: false }`;
    - `('denied', 'denied')` gives `{ granted: false, approximate: false, blocked: false }`;
    - `('never_ask_again', 'denied')` and `('never_ask_again', 'never_ask_again')` both give `blocked: true`.
  - `fromPositionError`: 1 gives `'denied'`, 2 `'services-off'`, 3 `'timeout'` and 5 `'failed'`.
- [ ] **Step 2: Run it and watch it fail**: `npx jest __tests__/location-permission.test.ts` FAILs.
- [ ] **Step 3: Implement** all five files.
- [ ] **Step 4: Verify**: `npx jest __tests__/location-permission.test.ts __tests__/src-structure.test.ts __tests__/design-tokens.test.ts` and `npx tsc --noEmit -p .` pass. The flow is exercised on the device in Task 9.
- [ ] **Step 5: Commit**

```bash
git add src/constants/map.ts src/lib/location-permission.ts src/hooks/use-device-location.ts src/components/pages/addresses __tests__/location-permission.test.ts
git commit -m "feat(addresses): device location and the permission sheet"
```

---

### Task 9: The address list

**Files:**
- Create: `src/components/pages/addresses/AddressesScreen.tsx`, `addresses/components/AddressCard.tsx`, `addresses/components/AddressActionRow.tsx`, `addresses/components/StickyActionBar.tsx`, `addresses/hooks/use-return-to-origin.ts`
- Modify: `src/app/MainNavigator.tsx` (register `Addresses`), `src/components/pages/profile/ProfileScreen.tsx` (the Saved Addresses row)

**Interfaces:**
- Consumes:
  - `useAddresses` and `useAddressMutations` (Task 6);
  - `addressTitle`, `addressLine`, `deliveryStatusOf`, `formatDistance`, `receiverLine` and `reconcileChoice` (Task 4);
  - `useLocationFlow` and `LocationPermissionSheet` (Task 8);
  - `useRouteToast` (Task 7), and `ConfirmDialog` and `PillButton` from `@/components/custom/` (Task 7).
- Produces:

```ts
// hooks/use-return-to-origin.ts
export const useReturnToOrigin = (from: AddressesOrigin): ((toast?: string) => void);
//  no toast → goBack();
//  'cart'    → navigate('Cart', { toast }, { pop: true })
//  'home'    → navigate('Tabs', { screen: 'Home', params: { toast } }, { pop: true })
//  'menu'    → navigate('Tabs', { screen: 'Menu', params: { toast } }, { pop: true })
//  'profile' → navigate('Tabs', { screen: 'Profile', params: { screen: 'ProfileMain', params: { toast } } }, { pop: true })

// components/StickyActionBar.tsx — the white footer with one ember button (CheckoutBar's look)
export const StickyActionBar: (p: {
  label: string; icon?: LucideIcon; isDisabled?: boolean; isLoading?: boolean;
  bottomInset: number; onPress(): void; onLayout?(e: LayoutChangeEvent): void;
}) => JSX.Element;

// components/AddressActionRow.tsx
export const AddressActionRow: (p: { variant: 'location' | 'add'; onPress(): void }) => JSX.Element;

// components/AddressCard.tsx
export const AddressCard: (p: {
  address: Address; ownPhone: string; isChosen: boolean;
  /** the server's default when it can't be delivered to: shows the muted "Current address" tag */
  isUndeliverableDefault: boolean;
  onPress(): void; onEdit(): void; onDelete(): void; onPin(): void;
}) => JSX.Element;
```

How the screen behaves:
- **Layout:**
  - A white top bar, built like `CartTopBar`: the safe-area strip and a bordered 38 px back button.
  - The title is "Saved addresses" when `from === 'profile'`, otherwise "Select delivery address".
  - Under the title, a `bg-sunken rounded-md` button drawn as a field: a Search icon and muted "Search for area, street name…". It navigates to `LocationSearch` with `{ returnTo: 'list' }`.
  - A `ScrollView` holds both action rows, then the content.
- **States:**
  - Pending with no data: `SkeletonCard count={3}`.
  - Error with no data: `ErrorState` with title "Couldn't load your addresses", message "Check your connection and try again." and `onRetry={refetch}`.
  - An empty list: `EmptyState` with a 96 px `bg-sunken` well holding a MapPin in `text-empty-glyph`, title "No saved addresses yet", message "Add your first delivery address so we know where to bring the smoky goodness.", and action "Add an address", which works like Add new address. No sticky bar.
  - Otherwise: the heading `Text variant="caption" tone="label"` "Saved addresses", then the cards with a 12 px gap.
- **The choice:**
  - `chosenId` is local state, kept current with `setChosenId(c => reconcileChoice(c, list))` whenever the list changes.
  - Tapping a deliverable card chooses it.
  - Tapping an out-of-zone card shows the toast `` `We don't deliver to ${title} yet` ``.
  - Tapping an unpinned card shows the toast "Pin this address on the map to deliver here".
- **The sticky bar:**
  - With a choice, it reads `` `Deliver to ${title}` `` with a MapPin icon.
  - Without one, it is disabled and reads "Choose an address we deliver to".
  - Pressing it:
    - if the chosen address is already the default, return to the origin with no toast;
    - otherwise call `makeDefault.mutate(id)`, then return with `` `Delivering to ${title}` ``.
- **Edit and pin:** Edit and Pin on map both navigate to `AddressForm` with `{ addressId }`.
- **Delete:**
  - Delete opens `ConfirmDialog` with `icon={Trash2}`, title "Delete this address?" and message `` `“${title}” will be removed permanently. This can't be undone.` ``. The buttons are "Keep it" and "Delete".
  - Confirming calls `remove.mutate(id)`, closes the dialog and shows the toast "Address deleted".
- **Use current location** calls `useLocationFlow({ onFix, onManual }).start()`:
  - `onFix` navigates to `AddressForm` with `{ start: { kind: 'fix', at, approximate } }`;
  - `onManual` navigates with `{ start: { kind: 'fallback' } }`.
- **Add new address** navigates to `AddressForm` with `{ start: { kind: 'device' } }`.
- **Toasts:**
  - `useRouteToast(showToast)` shows "Address saved" and "Address updated" arriving from the form.
  - The local `Toast` floats above the bar, using the bar's measured height, as on `CartScreen`.
- **Status bar:** set to dark content on focus, as `CartScreen` does.

How the card looks. Tokens only; the geometry is the design's:
- **Card:** `bg-surface rounded-xl px-4 py-3.5 border-[1.5px]`.
  - Chosen: `border-ember shadow-ember-glow`.
  - Otherwise: `border-card-hairline shadow-e1`.
- **"Currently selected" badge** on the chosen card:
  - placed `absolute top-0 right-4 -translate-y-1/2`, `bg-veg rounded-sm px-2 py-1`;
  - a Check icon in `text-on-ember` at size 9 and stroke 3.4;
  - the label "CURRENTLY SELECTED" as `micro` weight 800 in `on-ember`.
- **Radio:** a 22 px ring with `border-2`, `border-ember` when chosen or `border-control-off` otherwise, and an 11 px `bg-ember` dot when chosen. At `opacity-40` when undeliverable.
- **Type tile:** 26 px `rounded-md`.
  - Home: `bg-ember-tint` with a Home icon in `text-ember`.
  - Office: `bg-tile-pool` with Briefcase in `text-info`.
  - Other: `bg-tile-wheat` with MapPin in `text-tile-gold`.
  - Icons are size 14.
- **Title:** `body` weight 800, with the "Current address" tag beside it (`bg-sunken rounded-sm px-2 py-0.5`, `micro` in `label`).
- **Address line:** `fine` weight 500 in `ink-soft`, at most 2 lines.
- **The line under it:**
  - Deliverable: `` `${formatDistance(km)} away` `` in `fine` `label`.
  - Out of zone: `` `We don't deliver here yet · ${formatDistance(km)} away` `` in `fine` `chili`.
  - No pin: "Location needed" in `chili`, plus a `PillButton variant="ember-outline" size="sm"` labelled "Pin on map", with a MapPin icon.
- **Receiver line,** when `receiverLine()` isn't null: `micro` in `label`.
- **Edit and Delete:** each `border border-card-hairline rounded-md px-3 py-2`, with a Pencil or Trash2 icon (size 13, `text-ink-soft`) and a `micro` 700 label.
- **Undeliverable cards:** the title and lines sit at `opacity-60`; Edit and Delete stay full strength.

`AddressActionRow` has both variants' copy built in:
- **`location`:** a `bg-tile-pool` tile holding LocateFixed in `text-info`, the title "Use current location" in `body` 800 `info`, the subtitle "Enable GPS for precise delivery" in `micro` `label`, and a ChevronRight in `text-chevron`.
- **`add`:** a `border-dashed border-ember` row with a `bg-ember-tint` tile holding Plus in `text-ember`, the title "Add new address" in `ember`, and the subtitle "Save home, office or anywhere else".

- [ ] **Step 1: Implement** the files above. Register `<Stack.Screen name="Addresses" component={AddressesScreen} />` in `MainNavigator`. Point Profile's Saved Addresses row to `navigation.navigate('Addresses', { from: 'profile' })`.
- [ ] **Step 2: Static checks**: `npx tsc --noEmit -p . && npm run lint && npx jest` all pass.
- [ ] **Step 3: Device check** with `npm run android` and the owner's account. Open Profile → Saved Addresses and confirm:
  1. the loading skeletons, then the list or the empty state;
  2. with airplane mode on and no cache, the error state; Retry works once back online.

  If the account already has addresses, also confirm:

  3. tapping cards moves the radio and badge;
  4. "Deliver to …" returns to Profile with the toast "Delivering to …";
  5. Delete shows the dialog, and Keep it leaves the address;
  6. Use current location shows the sheet, and the system prompt appears after "Allow location access".

  Add, Edit and search open screens that later tasks build. Re-check these items after Task 11.
- [ ] **Step 4: Commit**

```bash
git add src/components/pages/addresses src/app/MainNavigator.tsx src/components/pages/profile/ProfileScreen.tsx
git commit -m "feat(addresses): address list with choose, deliver and delete"
```

---

### Task 10: The form's state (pure)

**Files:**
- Create: `src/lib/geo.ts`, `src/lib/address-form-state.ts`
- Test: `__tests__/address-form-state.test.ts`

**Interfaces:**
- Consumes: Task 3's types; Task 5's `AddressFormValues`, `validateField`, `validateAddressForm`, `cleanText`, `cleanPhone`, `cleanPinCode` and `TEXT_LIMITS`.
- Produces:

```ts
// src/lib/geo.ts
export const metersBetween = (a: Coordinates, b: Coordinates): number;   // haversine, R = 6_371_008.8 m

// src/lib/address-form-state.ts
export interface Owner { name: string; phone: string; phoneUsable: boolean }
export type LookupState =
  | { status: 'idle' }
  | { status: 'loading'; at: Coordinates }
  | { status: 'done'; lookup: LocationLookup }
  | { status: 'failed'; at: Coordinates; message: string };
export interface AddressFormState {
  mode: 'add' | 'edit';
  values: AddressFormValues;
  saved: Partial<Record<FormFieldKey, string>>;   // edit: the opening values; add: {}
  touched: Partial<Record<FormFieldKey, true>>;
  errors: FieldErrors;
  pin: Coordinates | null;
  locationSource: LocationSource;
  approximate: boolean;
  lookup: LookupState;
  placeName: string | null;
  formattedAddress: string | null;
  placeId: string | null;
}
export type AddressFormAction =
  | { type: 'edit'; field: FormFieldKey; value: string }
  | { type: 'blur'; field: FormFieldKey }
  | { type: 'setLabel'; label: AddressLabel }
  | { type: 'toggleContact' }
  | { type: 'pinPlaced'; at: Coordinates; source: LocationSource; approximate?: boolean }  // start, Locate me
  | { type: 'mapMoved'; at: Coordinates }                                                  // a customer drag settled
  | { type: 'lookupStarted'; at: Coordinates }
  | { type: 'lookupSucceeded'; lookup: LocationLookup }
  | { type: 'lookupFailed'; at: Coordinates; message: string }
  | { type: 'placePicked'; place: PickedPlace }
  | { type: 'validate' }
  | { type: 'serverErrors'; errors: FieldErrors };
export type AreaCardState =
  | { kind: 'locating' } | { kind: 'failed'; message: string } | { kind: 'unnamed' }
  | { kind: 'place'; title: string; subtitle: string };
export const FIELD_ORDER: FormFieldKey[];  // flat, floor, building, area, landmark, city, state, pinCode, customLabel, receiverName, receiverPhone
export const initialFormState: (a: { address?: Address; owner: Owner }) => AddressFormState;
export const addressFormReducer: (s: AddressFormState, a: AddressFormAction) => AddressFormState;
export const visibleFields: (s: AddressFormState) => { city: boolean; state: boolean; pinCode: boolean };
export const areaCard: (s: AddressFormState) => AreaCardState;
export const canSave: (s: AddressFormState) => boolean;          // pin set, and no lookup running
export const firstErrorField: (errors: FieldErrors) => FormFieldKey | null;  // by FIELD_ORDER
export const toAddressFields: (s: AddressFormState, owner: Owner) => AddressFields | null;  // null without a pin
```

The reducer's rules:
- **Initial add:**
  - values empty and label `home`;
  - `contactOn = !owner.phoneUsable`;
  - pin `null`, source `map`, lookup idle.
- **Initial edit:**
  - values from the address, with nulls as `''`;
  - `contactOn` is true when `address.contact !== owner.phone` or the owner's phone isn't usable;
  - when `contactOn`, the receiver name and phone come from the address; otherwise they are `''`;
  - pin, source, `formattedAddress` and `placeId` come from the address;
  - `saved` holds the opening values.
- **`edit`:**
  - cleans the value: `cleanPhone` for `receiverPhone`, `cleanPinCode` for `pinCode`, everything else as typed;
  - marks the field touched;
  - if the field had an error, re-checks it, so the error clears once the value passes.
- **`blur`:** if the field is touched, sets or clears its error with `validateField`.
- **`pinPlaced`:** sets pin, source and approximate (false by default), and clears `placeName`.
- **`mapMoved`:** sets the pin and source `map`, and clears `placeName`.
- **`lookupStarted`:** sets lookup to `{ status: 'loading', at }`.
- **`lookupSucceeded`:**
  - **Ignored unless** lookup is loading and `metersBetween(lookup.at, action.lookup.coordinates) < 1` (Review Focus 4).
  - Otherwise lookup becomes `done`, and:
    - `city`, `state` and `pinCode` take the lookup's non-null values;
    - untouched `building` takes `address.building ?? ''`;
    - untouched `area` takes `[street, area]` without the empty parts, joined with `', '`, or `''`;
    - lookup values are cut to `TEXT_LIMITS[field].max`;
    - `formattedAddress` and `placeId` take the lookup's values, or `null` when `address` is `null`.
- **`lookupFailed`:** ignored unless loading at the same spot (under 1 m). Otherwise lookup becomes `failed`; values and errors are untouched (Review Focus 5).
- **`placePicked`:** pin = the place's coordinates, source `manual`, `placeName = place.name`, then the lookup is applied as in `lookupSucceeded`, whatever the lookup state.
- **`validate`:** `errors = validateAddressForm(values, { show: visibleFields(state), saved })`.
- **`serverErrors`:** merges the given errors into `errors`.
- **`visibleFields`:** each of city, state and PIN is shown when its value is `''`, or the lookup failed, or the lookup is done and lacks that part (`address?.x == null`).
- **`areaCard`:**
  - `locating` while there is no pin or a lookup is loading;
  - `failed` with the lookup's message;
  - `unnamed` when the lookup is done with `address: null`;
  - otherwise `place`:
    - `title` is `placeName` if set; else the first non-empty of lookup area, lookup street, the first comma-separated part of `formattedAddress`, and `values.area`, joined to the city with `', '`;
    - `subtitle` is `` `${state} ${pinCode}` ``, trimmed.
- **`toAddressFields`:**
  - with the toggle on, name and contact are `cleanText(receiverName)` and `receiverPhone`; with it off, `owner.name` and `owner.phone`;
  - every text is cleaned, and empty `floor`, `landmark` and `customLabel` become `null`;
  - coordinates come from the pin.

- [ ] **Step 1: Write the failing tests**, one `it` per line:
  - Initial add: label `'home'`, `contactOn` false for `owner`, true for `{ ...owner, phoneUsable: false }`, and pin `null`.
  - Initial edit of `home`: values come from home and `contactOn` is false. Edit of `moms`: `contactOn` is true, with receiver `'Sunita Shah'` / `'9925011882'`.
  - `edit` cleans the phone and PIN: `'+91 98200 43310'` becomes `'9820043310'`, and `'380 009'` becomes `'380009'`.
  - `edit` clears an existing error: a state with `errors.flat`, then `edit flat '12'`, has no `errors.flat`.
  - `blur` shows an error for a touched empty `flat` (`'Enter your flat or house number'`), but not for an untouched one.
  - A lookup fills untouched building and area, plus city, state and PIN, but keeps a touched building.
  - A lookup with no street or area turns an untouched area into `''`.
  - A building of 200 characters from the lookup is cut to 150.
  - Stale lookup (Review Focus 4): start a lookup at A, then `mapMoved` to B, then start one at B. `lookupSucceeded` for A leaves the state equal to before; the lookup is still loading at B.
  - Failed lookup (Review Focus 5): after edits that left errors, `lookupFailed` at the current spot leaves `values` and `errors` equal to before, and `canSave` is true.
  - `mapMoved` sets source `'map'` and clears `placeName`. `pinPlaced` with `'gps'` keeps `'gps'`.
  - `placePicked` with `{ lookup: lookupAt(B), name: 'Titanium Square' }` sets source `'manual'`, `areaCard` title `'Titanium Square'` and the city from the lookup.
  - `visibleFields`: a lookup lacking `pinCode` shows the PIN field; an edit with an idle lookup and a saved city hides the city field.
  - `areaCard` gives each of `locating`, `failed` (with the message), `unnamed` and `place`. Its title falls back to the street, then to the first part of `formattedAddress`.
  - `canSave` is false while a lookup is loading and false without a pin.
  - `toAddressFields`: toggle off gives the owner's name and phone; toggle on gives the cleaned receiver; floor `''` becomes `null`; `'  Shanti   Apartments '` becomes `'Shanti Apartments'`.
  - `validate` with city hidden and empty gives no city error.
  - `firstErrorField({ area: 'x', flat: 'y' })` is `'flat'`.
  - `metersBetween(A, A)` is 0. Two points 0.0001° of latitude apart give `toBeCloseTo(11.1, 0)`.
- [ ] **Step 2: Run it and watch it fail**: `npx jest __tests__/address-form-state.test.ts` FAILs.
- [ ] **Step 3: Implement** `geo.ts` and `address-form-state.ts`.
- [ ] **Step 4: Run it and watch it pass**, then `npx jest __tests__/src-structure.test.ts`.
- [ ] **Step 5: Commit**

```bash
git add src/lib/geo.ts src/lib/address-form-state.ts __tests__/address-form-state.test.ts
git commit -m "feat(addresses): address form state"
```

---

### Task 11: The add and edit form

**Files:**
- Create: `src/components/pages/addresses/address-form/AddressFormScreen.tsx`
- Create: `address-form/components/PinMap.tsx`, `address-form/components/AreaCard.tsx`, `address-form/components/SaveAsPicker.tsx` and `address-form/components/ContactToggle.tsx`
- Create: `address-form/hooks/use-address-form.ts`
- Modify: `src/app/MainNavigator.tsx` (register `AddressForm`)

**Interfaces:**
- Consumes:
  - Task 10, in full;
  - `useAddresses` and `useAddressMutations` (Task 6);
  - `locationApi`, `errorMessage` and `addressFieldErrors` (Task 3);
  - `toNewAddress`, `buildAddressPatch`, `isUsableOwnPhone` and `formatDistance` (Task 4);
  - `inputLimit`, `TEXT_LIMITS`, `PIN_CODE_DIGITS` and `PHONE_DIGITS` (Task 5);
  - `useDeviceLocation`, `useLocationFlow` and `LocationPermissionSheet` (Task 8);
  - `useGoBackWithToast` (Task 7), and `StickyActionBar` (Task 9);
  - the constants in `src/constants/map.ts`.
- Produces:

```ts
// components/PinMap.tsx
export interface PinMapHandle { moveTo(at: Coordinates): void }   // animateToRegion with STREET_DELTA over 350 ms
export const PinMap: ForwardRefExoticComponent<{
  initialCenter: Coordinates;
  onSettled(center: Coordinates, isGesture: boolean): void;  // details?.isGesture ?? true
  onLocateMe(): void; onBack(): void;
} & RefAttributes<PinMapHandle>>;

// components/AreaCard.tsx
export const AreaCard: (p: {
  card: AreaCardState; outOfZoneKm: number | null; approximate: boolean;
  onChange(): void; onRetry(): void;
}) => JSX.Element;

// components/SaveAsPicker.tsx
export const SaveAsPicker: (p: { value: AddressLabel; onChange(label: AddressLabel): void }) => JSX.Element;

// components/ContactToggle.tsx
export const ContactToggle: (p: { isOn: boolean; onToggle(): void }) => JSX.Element;

// hooks/use-address-form.ts
export const useAddressForm: (params: MainStackParamList['AddressForm']) => {
  mode: 'add' | 'edit'; isMissing: boolean;                 // edit target not in the list
  state: AddressFormState; show: ReturnType<typeof visibleFields>; card: AreaCardState;
  outOfZoneKm: number | null;                               // the latest lookup's distance when it isn't serviceable
  initialCenter: Coordinates; mapRef: RefObject<PinMapHandle | null>;
  fieldRefs: Record<FormFieldKey, RefObject<TextInput | null>>;
  setField(f: FormFieldKey, v: string): void; blurField(f: FormFieldKey): void;
  setLabel(l: AddressLabel): void; toggleContact(): void;
  onMapSettled(center: Coordinates, isGesture: boolean): void; retryLookup(): void;
  locateFlow: LocationFlow;                                 // Locate me: onFix moves the map and looks up; onManual just closes
  save(): Promise<void>; isSaving: boolean; canSave: boolean;
};
```

How `useAddressForm` behaves. The order of these effects is not obvious from the types:
- **Setup:**
  - `owner` comes from `useAuthStore(s => s.user)`: name `cleanText(\`${firstName ?? ''} ${lastName ?? ''}\`)`, phone `phoneNumber`, and `phoneUsable` from `isUsableOwnPhone(countryCode, phoneNumber)`.
  - An edit's address is `useAddresses().data?.find(a => a.id === addressId)`.
  - `initialCenter` is the first of: the picked coordinates, the address's coordinates, `start.at` for a fix start, and `FALLBACK_CENTER`.
- **On mount:**
  - with `picked`, dispatch `placePicked`, then `setParams({ picked: undefined })`;
  - an edit with a pin does nothing, because there is no automatic lookup;
  - a fix start dispatches `pinPlaced(at, 'gps', approximate)`, then looks up;
  - a fallback start dispatches `pinPlaced(FALLBACK_CENTER, 'map')`, then looks up;
  - anything else (a device start, no start, or an unpinned edit) calls the silent `locate()`:
    - a fix moves the map, dispatches `pinPlaced(fix.at, 'gps', approximate)` and looks up;
    - anything else dispatches `pinPlaced(FALLBACK_CENTER, 'map')` and looks up.
- **A later `picked` param** (Change returning from search): dispatch `placePicked`, `moveTo` its coordinates, then clear the param.
- **Programmatic moves:** `moveTo` records the target. When `onMapSettled` fires within `LOOKUP_MIN_MOVE_M` of that target, it is consumed and ignored.
- **A customer drag:** a settle with `isGesture` dispatches `mapMoved`, then schedules a lookup after `LOOKUP_SETTLE_MS`. The lookup is skipped when the pin is within `LOOKUP_MIN_MOVE_M` of the last lookup.
- **Each lookup:**
  - aborts the previous `AbortController`;
  - dispatches `lookupStarted(at)`;
  - calls `locationApi.reverseGeocode(at, signal)`;
  - dispatches `lookupSucceeded`, or, unless aborted, `lookupFailed(at, errorMessage(e, "Couldn't look up the address"))`.
- **`retryLookup`** runs a lookup at the current pin, ignoring the move threshold.
- **`save()`:**
  1. Validate the current state synchronously with `validateAddressForm`. If there are errors, dispatch `validate` and focus `fieldRefs[firstErrorField(errors)]`; the `FormScreen` scrolls the focused input into view.
  2. Otherwise build `fields = toAddressFields(state, owner)`.
  3. Add: `create.mutateAsync(toNewAddress(fields, lookup.status === 'done' && lookup.lookup.isServiceable))`, then `goBackWithToast('Address saved')`.
  4. Edit: `update.mutateAsync({ id, patch: buildAddressPatch(address, fields) })`, then `goBackWithToast('Address updated')`.
  5. On failure: if `addressFieldErrors(e)` isn't empty, dispatch `serverErrors` and focus the first; otherwise `useAppToast().error("Couldn't save the address", errorMessage(e, 'Please try again.'))`.
  6. `isSaving` guards against a double tap.
- **On unmount:** abort the lookup and clear the timers.

What the screen looks like. Tokens only; the geometry is the design's:
- **Root:** `View flex-1 bg-canvas`.
- **`PinMap`** at `MAP_HEIGHT`:
  - **Map:** `MapView` with `provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT}`.
    - Off: toolbar, compass, zoom controls, the my-location button, rotate and pitch.
    - `showsUserLocation` is false.
    - The pin lifts on `onRegionChange` through a Reanimated shared value: the pin moves up 8 px and its shadow shrinks to 0.6.
  - **Pin overlay:** `pointerEvents="none"`, its tip exactly at the map's centre.
    - A react-native-svg 38×46 path, `M19 45C19 45 34 28 34 16A15 15 0 1 0 4 16C4 28 19 45 19 45Z`.
    - Filled with `useClassColor('text-ember')`, with a 2.5 stroke of `useClassColor('text-on-ember')`.
    - A white centre circle at `cx 19 cy 16 r 5.5`.
    - A blurred 26×8 `bg-scrim` ellipse under the tip.
  - **Chrome:**
    - top centre, a `bg-hero rounded-md px-3 py-2` chip reading "Move the map to set your exact spot" (`micro` 700 `on-hero`);
    - top left, a 40 px `bg-surface rounded-md shadow-e2` back button;
    - bottom right, a `bg-surface rounded-md shadow-e2` "Locate me" chip with LocateFixed in `text-info` and `micro` 800 `info`.
- **Form sheet:** `FormScreen`, with className `-mt-4 rounded-t-sheet bg-canvas`, horizontal padding 18 and `bottomOffset={barHeight + 24}`. Top to bottom:
  1. **Grabber:** 40×5, `bg-border-strong`, `rounded-pill`.
  2. **Title:** `Text variant="h2"`, "Add address details" or "Edit address".
  3. **`AreaCard`:**
     - `bg-surface border border-card-hairline rounded-lg px-3.5 py-3`, with an ember MapPin and a "Change" link (`micro` 700 `ember`) that navigates to `LocationSearch` with `{ returnTo: 'form' }`.
     - `locating`: "Locating…" in `muted`.
     - `failed`: the message, plus a "Retry" link.
     - `unnamed`: "We couldn't name this spot, add the details below".
     - `place`: the title in `body` 800, and the subtitle in `fine` `label`.
     - Out of zone: under it, a `bg-tile-chili rounded-md` banner with CircleAlert, reading `` `We don't deliver here yet · ${formatDistance(km)} away` `` in `chili`.
     - Approximate location: a `bg-sunken` note, "Precise location is off, so move the map to your exact spot."
  4. **Text fields:**
     - A row with `TextField` "Flat / house no." (placeholder "351") and "Floor (opt.)" (placeholder "4th"), each `flex-1`.
     - "Building / apartment" (placeholder "Maison Residency").
     - "Area / street" (placeholder "Auto-filled from map").
     - "Landmark (opt.)" (placeholder "Near Maison Metro").
     - When visible: "City", "State", and "PIN code" (`keyboardType="number-pad"`).
     - Every text field gets `maxLength={inputLimit(field, state.saved[field])}`; PIN code and phone get `PIN_CODE_DIGITS` and `PHONE_DIGITS` instead. Every field also gets `error`, `onBlur`, its ref and `returnKeyType="next"`.
     - Names, building, area, landmark, city and state use `autoCapitalize="words"`. Flat, floor and PIN use `autoCorrect={false}`.
  5. **`SaveAsPicker`:** a caption "Save as", then three `flex-1` chips with a `border-[1.5px] rounded-lg py-3` and the icon above the label.
     - Home uses the Home icon, Office uses Briefcase and Other uses MapPin.
     - Selected: `border-ember bg-ember-wash`, the icon in `text-ember` and the label in `ember-pressed`.
     - Otherwise: `border-hairline bg-surface`, the icon in `text-muted` and the label in `ink-soft`.
  6. **Custom name,** when `label === 'other'`: `TextField` "Custom name" (placeholder "e.g. Mom's Place", `maxLength` 30), with a right-aligned `` `${length}/30` `` counter in `micro` `label`.
  7. **`ContactToggle`:**
     - a `bg-sunken` tile with a UserRound icon in `text-muted`;
     - "Add contact details" in `body` 700, and "Delivering to someone else? Add their name & number" in `micro` `label`;
     - HeroUI `Switch`, with track colours from `useClassColor('text-switch-track-off')` and `useClassColor('text-veg')`, as `NotificationSettingsScreen` builds them.
  8. **Receiver fields,** when the toggle is on: a row with "Receiver's name" (flex 1.2) and "Phone" (`prefix="+91"`, `number-pad`, flex 1).
- **Save bar:** a `StickyActionBar` labelled "Save address" or "Update address", with `isDisabled={!canSave}` and `isLoading={isSaving}`. It sits inside `KeyboardStickyView` from `react-native-keyboard-controller`, so it rides above the keyboard.
- **Missing edit target:** `EmptyState` with title "This address no longer exists", message "It may have been deleted on another device." and action "Go back".
- **Permission sheet:** `LocationPermissionSheet` whenever `locateFlow.sheet` is set.

- [ ] **Step 1: Implement** the files above, and register `AddressForm` in `MainNavigator`.
- [ ] **Step 2: Static checks**: `npx tsc --noEmit -p . && npm run lint && npx jest` all pass.
- [ ] **Step 3: Device check** on the owner's phone. Confirm each:
  1. **Add new address with location allowed:** the map opens on the phone's position, the area card fills in, and Save creates the address. The list shows it as "Currently selected", with the toast "Address saved".
  2. **Drag the map:** the pin lifts and drops, and about 0.4 s after the map stops the area card updates. A tiny nudge under 10 m does not trigger a lookup.
  3. **Locate me** moves the map back to the phone's position.
  4. **Save with Flat empty:** the error "Enter your flat or house number" shows and the field gets focus. Typing clears the error.
  5. **A spot more than 5 km away,** such as Gandhinagar, gives the chili banner. Save still works, and the list shows the address as out of zone.
  6. **Edit:** the saved values appear with no lookup. Changing the landmark and saving gives the toast "Address updated".
  7. **"Add contact details"** shows the receiver fields. A pasted "+91 99250 11882" becomes "9925011882".
  8. **With the keyboard open,** the save bar sits above the keyboard.
  9. **Airplane mode during a lookup:** the area card shows the failure with Retry, and typing still works.
- [ ] **Step 4: Commit**

```bash
git add src/components/pages/addresses/address-form src/app/MainNavigator.tsx
git commit -m "feat(addresses): add and edit with a map pin"
```

---

### Task 12: Place search

**Files:**
- Create: `src/lib/session-token.ts`
- Create: `src/components/pages/addresses/location-search/LocationSearchScreen.tsx`, `location-search/hooks/use-place-search.ts` and `location-search/components/SuggestionRow.tsx`
- Modify: `src/app/MainNavigator.tsx` (register `LocationSearch`)
- Test: `__tests__/session-token.test.ts`

**Interfaces:**
- Consumes:
  - `locationApi`, `errorMessage` and `errorStatus` (Task 3), and `formatDistance` (Task 4);
  - `SEARCH_MIN_CHARS` and `SEARCH_MAX_CHARS` (Task 5), and `SEARCH_DEBOUNCE_MS` (Task 8);
  - `useLocationFlow`, `LocationPermissionSheet`, `AddressActionRow` and `PillButton` (Tasks 7–9).
- Produces:

```ts
// src/lib/session-token.ts
export const newSessionToken = (): string;   // UUID v4 from Math.random (Hermes has no crypto.randomUUID)

// location-search/hooks/use-place-search.ts
export type SearchState =
  | { kind: 'hint' } | { kind: 'loading' } | { kind: 'empty' }
  | { kind: 'results'; items: PlaceSuggestion[] } | { kind: 'error'; message: string };
export const usePlaceSearch: () => {
  query: string; setQuery(next: string): void; state: SearchState;
  retry(): void; pick(s: PlaceSuggestion): Promise<PickedPlace>;
};
```

How search behaves:
- **Typing:**
  - `setQuery` caps the text at `SEARCH_MAX_CHARS`.
  - The session token is created when the query first becomes non-empty.
  - Under `SEARCH_MIN_CHARS` trimmed characters, the search aborts any request in flight and shows `hint`.
  - Otherwise, after `SEARCH_DEBOUNCE_MS`, it aborts the previous request and starts a new one with a fresh `AbortController` and the next request number.
  - The request is `locationApi.autocomplete(trimmed, token, signal)`. Its answer is applied only if its number is still the latest: `results`, or `empty` when there are no items.
  - On failure (not abort), the state becomes `error` with `errorMessage(e, "Couldn't search right now")`.
- **`pick`:** awaits `locationApi.place(placeId, token)`, discards the token so the next search gets a new one, and resolves `{ lookup, name: primaryText }`.
- **`retry`** re-runs the current query at once.

What the screen looks like:
- **Top bar:** a white bar like `CartTopBar`, with the back button and an auto-focused `TextInput` (placeholder "Search for area, street name…", `returnKeyType="search"`, `autoCorrect={false}`). A clear (X) button appears while there is text, like `MenuTopBar`'s.
- **Use current location:** with `returnTo === 'list'` only, an `AddressActionRow variant="location"` at the top. It runs `useLocationFlow`:
  - `onFix` calls `navigation.replace('AddressForm', { start: { kind: 'fix', at, approximate } })`;
  - `onManual` calls `navigation.replace('AddressForm', { start: { kind: 'fallback' } })`.
- **Body, by state:**
  - `hint`: "Type at least 3 letters" in `muted`, centred.
  - `loading`: a spinner row.
  - `results`: a `FlatList` with `keyboardShouldPersistTaps="handled"` of `SuggestionRow`s. Each row has a `bg-sunken` MapPin tile, the primary text in `body` 700, the secondary text on one line in `fine` `muted`, and `formatDistance(km)` on the right in `fine` `label` when known.
  - `empty`: "No places found, try a nearby landmark".
  - `error`: the message, a `PillButton` "Retry", and a `PillButton variant="outline"` "Enter address manually". From the list, that replaces the screen with `AddressForm` and `{ start: { kind: 'fallback' } }`; from the form, it goes back.
- **Picking a result:**
  - The row shows a spinner while the place loads.
  - From the list: `navigation.replace('AddressForm', { picked })`.
  - From the form: `navigation.popTo('AddressForm', { picked }, { merge: true })`.
  - On failure: status 404 shows `useAppToast().error("That place couldn't be found", 'Search again.')`; anything else shows the server's message.

- [ ] **Step 1: Write the failing test** `__tests__/session-token.test.ts`:
  - a token matches `/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/`;
  - it also matches the backend's rule `/^[A-Za-z0-9_-]{1,36}$/`;
  - 100 tokens are all distinct.
- [ ] **Step 2: Run it and watch it fail**: `npx jest __tests__/session-token.test.ts` FAILs.
- [ ] **Step 3: Implement** the files above, and register `LocationSearch` in `MainNavigator`.
- [ ] **Step 4: Verify**: `npx jest && npx tsc --noEmit -p . && npm run lint` pass.
- [ ] **Step 5: Device check:**
  1. Type "ti": the hint shows.
  2. Type "titanium sq": suggestions appear, with distances.
  3. Pick one: the form opens at the place, and its name is in the area card.
  4. Back from that form returns to the list, not to search.
  5. In the form, Change and pick another place: the map moves, and what you typed in Flat is kept.
  6. Search from the form doesn't show "Use current location".
- [ ] **Step 6: Commit**

```bash
git add src/lib/session-token.ts src/components/pages/addresses/location-search src/app/MainNavigator.tsx __tests__/session-token.test.ts
git commit -m "feat(addresses): place search"
```

---

### Task 13: Real delivery address on Home, Menu and Cart

**Files:**
- Modify: `src/components/pages/home/components/HomeHeader.tsx`, `src/components/pages/home/HomeScreen.tsx`
- Modify: `src/components/pages/menu/components/MenuTopBar.tsx`, `src/components/pages/menu/MenuScreen.tsx`
- Modify: `src/components/pages/cart/components/DeliveryCard.tsx`, `src/components/pages/cart/components/CheckoutBar.tsx`, `src/components/pages/cart/CartScreen.tsx`
- Modify: `src/data/checkout.ts` (remove `DELIVERY` and its now-unused `SERVICE` import, and drop `DELIVERY` from the header comment), `src/types/checkout.types.ts` (remove `DeliveryDetails`)

**Interfaces:**
- Consumes: `useCurrentAddress` (Task 6); `homeHeaderCopy`, `menuBarCopy`, `checkoutBlocker`, `addressTitle`, `addressLine` and `formatDistance` (Task 4); `useRouteToast` (Task 7).
- Produces:
  - **`HomeHeader`:**
    - Props: `{ current: CurrentAddress; onPressAddress(): void; onSearch?; onNotifications?; hasUnread? }`.
    - The caption and line come from `homeHeaderCopy`. The caption is `ember`, or `chili` when the tone is `alert`. The line is `on-hero`, or `hero-muted` when `quiet`.
    - The whole left block is a `TouchableOpacity` with `accessibilityRole="button"` and `accessibilityLabel` `` `Change delivery address. ${caption}, ${line}` ``.
    - Draw the existing `ChevronDown` through `Icon` with `className="text-hero-muted"`. Passing a class straight to lucide does nothing; see `Icon.tsx`.
  - **`MenuTopBar`:**
    - Props: `{ current: CurrentAddress; onPressAddress(): void; query; onChangeQuery; onBack }`.
    - The delivery line is `menuBarCopy(current, SERVICE.etaMinutes)` in `hero-muted`, or `hero-danger` when the tone is `alert`.
    - The MapPin and the line together form a button labelled "Change delivery address".
  - **`DeliveryCard`:** props `{ current: CurrentAddress; etaMinutes: number; onChange(): void; onPin(addressId: number): void; onAdd(): void; onRetry(): void }`.

| `current` | Top line (`body` 800) | Second line (`fine`, `muted`) | Button | Strip |
|---|---|---|---|---|
| deliverable | `Delivering to {title}` | `addressLine` | Change → `onChange` | Bike icon, `Arrives in ~{eta} min` and `· {formatDistance(km)} away` |
| out-of-zone | `We don't deliver to {title} · {formatDistance(km)} away`, in `chili` | `addressLine` | Change | none |
| no-pin | `Location needed for {title}` | `addressLine` | Pin on map → `onPin(id)` | none |
| none | `Add a delivery address` | `We'll check that we deliver there` | Add → `onAdd` | none |
| loading | a heroui `Skeleton` line, `h-4 w-2/3` | — | — | none |
| unavailable | `Couldn't load your address` | `Check your connection and try again.` | Retry → `onRetry` | none |

  - **`CheckoutBar`:** a new prop, `addressBlocker: string | null`.
    - `canPay = bill.shortfall === 0 && !addressBlocker`.
    - The button label is `addressBlocker`, else `'Add more items'` while there is a shortfall, else `'Proceed to Pay'`. Its accessibility label follows.
    - The shortfall note is unchanged.
  - **The screens:**
    - **Home:** drop the `ADDRESS` constant. Open the list with `navigation.navigate('Addresses', { from: 'home' })`, and add `useRouteToast(m => showToast(m, 'ember'))`.
    - **Menu:** drop `ADDRESS`. Open the list with `{ from: 'menu' }`, and add `useRouteToast(showToast)`.
    - **Cart:**
      - `const { current, refetch } = useCurrentAddress()`;
      - `onChange` opens `Addresses` with `{ from: 'cart' }`, `onPin` opens `AddressForm` with `{ addressId }`, `onAdd` opens `AddressForm` with `{ start: { kind: 'device' } }`, and `onRetry` calls `refetch`;
      - `addressBlocker={checkoutBlocker(current)}` and `useRouteToast(showToast)`;
      - remove the `DELIVERY` import.

- [ ] **Step 1: Implement** the changes above.
- [ ] **Step 2: Static checks**: `npx tsc --noEmit -p . && npm run lint && npx jest` pass. `grep -rn "DELIVERY\b\|DeliveryDetails\|351 Maison" src` finds only `OrderMetaCard`'s `'DELIVERY'` label.
- [ ] **Step 3: Device check:**
  1. The Home header shows the current address; tapping it opens the list.
  2. Choosing Office returns to Home with the toast "Delivering to Office", and the header updates.
  3. Same from Menu.
  4. The Cart shows Delivering to …, Arrives in ~30 min and the distance.
  5. Choosing the out-of-zone address puts the chili line on the card, and Proceed to Pay is disabled with "Choose a deliverable address".
  6. Change returns with a toast.
  7. Relaunch the app: the header shows the address at once, from the cache.
  8. Log out and sign in as another number: no addresses from the previous account show.
- [ ] **Step 4: Commit**

```bash
git add src/components/pages/home src/components/pages/menu src/components/pages/cart src/data/checkout.ts src/types/checkout.types.ts
git commit -m "feat(addresses): real delivery address on Home, Menu and Cart"
```

---

### Task 14: CLAUDE.md and final verification

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Update `CLAUDE.md`**
  - **Folder Structure:** `components/custom/` now also holds `ConfirmDialog` and `PillButton`.
  - **Navigation:**
    - `MainNavigator` now has `Addresses` (`{ from, toast }`), `AddressForm` and `LocationSearch`;
    - Home, Menu and Cart take a `toast` param, shown through `useRouteToast`;
    - the list goes back to its origin through `useReturnToOrigin`.
  - **State Management:**
    - TanStack Query: `queryClient` in `src/lib/query-client.ts`, the `['addresses']` list cached in MMKV, and `QueryProvider`;
    - `auth.store.clearSession()`;
    - session renewal through `src/lib/api/session.ts`.
  - **Current State:**
    - saved addresses talk to the real API;
    - the Home header, the Menu bar and the Cart delivery card read the current address;
    - `DELIVERY` is gone from the checkout seams table;
    - a short "Maps and location" note: the app key is for the Maps SDK only, lookups go through `/user/location/*`, the fallback centre is the kitchen, and iOS uses Apple Maps.
- [ ] **Step 2: The full gate**

Run: `npx jest && npx tsc --noEmit -p . && npm run lint`
Expected: every suite passes (more than the baseline's 850 tests), with no type or lint errors.

- [ ] **Step 3: The spec's manual checklist** on the owner's phone:
  - add by GPS, by search and by dragging;
  - edit with and without moving the pin;
  - pin an old unpinned address, if one exists;
  - delete the default address;
  - an out-of-zone address in the list, the Cart and on Home;
  - permission denied, then blocked, then location services off;
  - airplane mode during a lookup;
  - the 429 message, by firing many lookups;
  - sign in, leave the app for more than 15 minutes and come back: addresses load with no new OTP login.

  Report any item that fails with what was seen. Don't mark it done.
- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: CLAUDE.md for saved addresses"
```

- [ ] **Step 5: Hand-off**
  - Report what shipped and what couldn't be checked: iOS `pod install` and an iOS run need a Mac.
  - Then remind the owner of the agreed next step: the React Native 0.88 upgrade, with React 19.3, Reanimated 4.7 and Worklets 0.13, on its own branch.
