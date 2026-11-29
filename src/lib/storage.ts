import { createMMKV } from 'react-native-mmkv';
import type { StoredUserProfile } from '@/types/user.types';
import type { NotificationPreferences } from '@/types/notification.types';
import type { Address } from '@/types/address.types';
import type { Menu } from '@/types/menu.types';

/**
 * Global MMKV storage instance.
 * MMKV is a fast, synchronous, persistent key-value store — the React Native
 * equivalent of browser cookies/localStorage for secure session persistence.
 */
export const storage = createMMKV({
  id: 'jjs-kitchen-storage',
});

// ─────────────────────────────────────────────────────────────────────────────
// Storage Keys — single source of truth, prevents typo bugs
// ─────────────────────────────────────────────────────────────────────────────
export const StorageKeys = {
  ACCESS_TOKEN: 'access_token',
  REFRESH_TOKEN: 'refresh_token',
  USER_PROFILE: 'user_profile', // renamed from user_data for clarity
  AVATAR_ID: 'avatar_id', // index into the preset avatar set — device-local
  NOTIFICATION_PREFS: 'notification_prefs', // which topics are on — device-local
  ADDRESSES: 'addresses', // the last fetched address list — for instant first paint
  /**
   * The last fetched menu, for the Menu's instant first paint. Versioned, so
   * a shape change never reads an old copy; personal once the products call
   * carries `is_favourite`, so it goes at logout like the addresses.
   */
  MENU: 'menu_v1',
} as const;

// ── Access Token ──────────────────────────────────────────────────────────────
export const getAccessToken = (): string | undefined =>
  storage.getString(StorageKeys.ACCESS_TOKEN);

export const setAccessToken = (token: string): void =>
  storage.set(StorageKeys.ACCESS_TOKEN, token);

// ── Refresh Token ─────────────────────────────────────────────────────────────
export const getRefreshToken = (): string | undefined =>
  storage.getString(StorageKeys.REFRESH_TOKEN);

export const setRefreshToken = (token: string): void =>
  storage.set(StorageKeys.REFRESH_TOKEN, token);

// ── User Profile ──────────────────────────────────────────────────────────────
export const getUserProfile = (): StoredUserProfile | null => {
  const raw = storage.getString(StorageKeys.USER_PROFILE);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as StoredUserProfile;
  } catch {
    return null;
  }
};

export const setUserProfile = (profile: StoredUserProfile): void =>
  storage.set(StorageKeys.USER_PROFILE, JSON.stringify(profile));

// ── Avatar ────────────────────────────────────────────────────────────────────
/**
 * The chosen preset avatar, as an index into AVATARS (src/constants/avatars.ts).
 *
 * Device-local on purpose: the backend's profile has no avatar field, so this
 * is a preference rather than account data. It is still cleared on logout —
 * the next person to sign in on this device should not inherit it.
 */
export const getAvatarId = (): number | null => {
  const raw = storage.getNumber(StorageKeys.AVATAR_ID);
  return typeof raw === 'number' ? raw : null;
};

export const setAvatarId = (id: number): void =>
  storage.set(StorageKeys.AVATAR_ID, id);

// ── Notification preferences ──────────────────────────────────────────────────
/**
 * Which notification topics are on. Device-local until the backend has a
 * preferences endpoint, and cleared on logout like the avatar.
 *
 * Returned as stored, possibly partial: a topic added after this was written
 * is absent, and the store fills it in from its defaults.
 */
export const getNotificationPrefs =
  (): Partial<NotificationPreferences> | null => {
    const raw = storage.getString(StorageKeys.NOTIFICATION_PREFS);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as Partial<NotificationPreferences>;
    } catch {
      return null;
    }
  };

export const setNotificationPrefs = (prefs: NotificationPreferences): void =>
  storage.set(StorageKeys.NOTIFICATION_PREFS, JSON.stringify(prefs));

// ── Saved addresses ───────────────────────────────────────────────────────────
/**
 * The last address list the server sent. Not the source of truth — the
 * server is — but it lets the Home header and the Cart show the customer's
 * address the moment the app opens, while the list refetches. Cleared on
 * logout: the next person on this device must not see it.
 */
export const getCachedAddresses = (): Address[] | undefined => {
  const raw = storage.getString(StorageKeys.ADDRESSES);
  if (!raw) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Address[]) : undefined;
  } catch {
    return undefined;
  }
};

export const setCachedAddresses = (list: Address[]): void =>
  storage.set(StorageKeys.ADDRESSES, JSON.stringify(list));

// ── Menu ──────────────────────────────────────────────────────────────────────
/**
 * The last menu the server sent. Not the source of truth — the server is —
 * but it lets the Menu paint the moment it opens, while the menu refetches.
 * Anything that doesn't parse to `{ categories: [], dishes: [] }` is ignored.
 */
export const getCachedMenu = (): Menu | undefined => {
  const raw = storage.getString(StorageKeys.MENU);
  if (!raw) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed !== null &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as Menu).categories) &&
      Array.isArray((parsed as Menu).dishes)
    ) {
      return parsed as Menu;
    }
    return undefined;
  } catch {
    return undefined;
  }
};

export const setCachedMenu = (menu: Menu): void =>
  storage.set(StorageKeys.MENU, JSON.stringify(menu));

/**
 * Counts sign-outs on this device. Work that started under one session (a
 * list refetch, an optimistic rollback, a save) checks it before writing, so
 * an answer that lands after sign-out can't put the previous customer's
 * addresses back for the next one.
 */
let epoch = 0;
export const sessionEpoch = (): number => epoch;

// ── Session management ────────────────────────────────────────────────────────
/**
 * Atomically wipe ALL auth data from persistent storage.
 * Called on logout so no personal information lingers on-device.
 */
export const clearAuthData = (): void => {
  epoch += 1;
  storage.remove(StorageKeys.ACCESS_TOKEN);
  storage.remove(StorageKeys.REFRESH_TOKEN);
  storage.remove(StorageKeys.USER_PROFILE);
  storage.remove(StorageKeys.AVATAR_ID);
  storage.remove(StorageKeys.NOTIFICATION_PREFS);
  storage.remove(StorageKeys.ADDRESSES);
  storage.remove(StorageKeys.MENU);
};

/**
 * Returns true if a valid access token exists in storage,
 * used as a lightweight "is session alive?" check on app boot.
 */
export const hasActiveSession = (): boolean =>
  !!storage.getString(StorageKeys.ACCESS_TOKEN);
