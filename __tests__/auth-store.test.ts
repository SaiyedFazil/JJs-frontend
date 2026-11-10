import type { AuthResponse } from '../src/types/api.types';
import type { StoredUserProfile } from '../src/types/user.types';

jest.mock('../src/lib/storage', () => ({
  clearAuthData: jest.fn(),
  getAccessToken: jest.fn(),
  getRefreshToken: jest.fn(),
  getUserProfile: jest.fn(),
  setAccessToken: jest.fn(),
  setRefreshToken: jest.fn(),
  setUserProfile: jest.fn(),
  getAvatarId: jest.fn(() => null),
  setAvatarId: jest.fn(),
  getNotificationPrefs: jest.fn(() => null),
  setNotificationPrefs: jest.fn(),
}));

const mockLogout = jest.fn();
jest.mock('../src/lib/api/auth/auth-api', () => ({
  authApi: { logout: () => mockLogout() },
}));

/**
 * What auth.store hands the HTTP client at load, for session renewal. The
 * holder lives inside the mock because auth.store registers during import,
 * before this file's own top-level code has run.
 */
jest.mock('../src/lib/api/session', () => {
  const registered: { current?: unknown } = {};
  return {
    registered,
    registerSession: (handlers: unknown) => {
      registered.current = handlers;
    },
  };
});

/** Signing out must also drop the cached server data (the address list). */
jest.mock('../src/lib/query-client', () => ({
  queryClient: { clear: jest.fn() },
}));

import * as storage from '../src/lib/storage';
import { queryClient } from '../src/lib/query-client';
import type { SessionHandlers } from '../src/lib/api/session';
import { useAuthStore } from '../src/store/auth.store';
import { useProfileStore } from '../src/store/profile.store';
import { DEFAULT_AVATAR_ID } from '../src/constants/avatars';
import {
  DEFAULT_NOTIFICATION_PREFS,
  useNotificationSettingsStore,
} from '../src/store/notification-settings.store';

const profile: StoredUserProfile = {
  id: 1,
  firstName: 'Asha',
  lastName: 'Rao',
  email: null,
  countryCode: '+91',
  phoneNumber: '9999999999',
  role: 'user',
  status: 'active',
};

const verified = (overrides: Partial<AuthResponse> = {}): AuthResponse => ({
  ...profile,
  isOtpVerified: true,
  accessToken: 'access',
  refreshToken: 'refresh',
  profileCompleted: false,
  ...overrides,
});

const GUEST = {
  isAuthenticated: false,
  user: null,
  accessToken: null,
  refreshToken: null,
  isFirstLaunch: true,
  profileCompleted: true,
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState(GUEST);
});

afterEach(() => jest.useRealTimers());

describe('setAuth — profile completion after OTP', () => {
  it('counts both names as complete even when the server flag is false', () => {
    useAuthStore.getState().setAuth(verified());
    expect(useAuthStore.getState().profileCompleted).toBe(true);
  });

  it('treats a whitespace-only name as missing', () => {
    useAuthStore.getState().setAuth(verified({ lastName: '   ' }));
    expect(useAuthStore.getState().profileCompleted).toBe(false);
  });

  it('trusts the server flag when a name is missing', () => {
    useAuthStore
      .getState()
      .setAuth(verified({ firstName: null, profileCompleted: true }));
    expect(useAuthStore.getState().profileCompleted).toBe(true);
  });

  it('keeps only profile fields on the user', () => {
    useAuthStore.getState().setAuth(verified());
    expect(useAuthStore.getState().user).toEqual(profile);
    expect(useAuthStore.getState().accessToken).toBe('access');
  });

  it('persists to storage on the next tick, not synchronously', () => {
    jest.useFakeTimers();
    useAuthStore.getState().setAuth(verified());
    expect(storage.setAccessToken).not.toHaveBeenCalled();
    jest.runOnlyPendingTimers();
    expect(storage.setAccessToken).toHaveBeenCalledWith('access');
    expect(storage.setRefreshToken).toHaveBeenCalledWith('refresh');
    expect(storage.setUserProfile).toHaveBeenCalledWith(profile);
  });
});

describe('rehydrate — profile completion after relaunch', () => {
  it('restores a session whose profile has both names', () => {
    jest.mocked(storage.getAccessToken).mockReturnValue('access');
    jest.mocked(storage.getUserProfile).mockReturnValue(profile);
    useAuthStore.getState().rehydrate();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().profileCompleted).toBe(true);
  });

  it('judges completion by names alone', () => {
    jest.mocked(storage.getAccessToken).mockReturnValue('access');
    jest
      .mocked(storage.getUserProfile)
      .mockReturnValue({ ...profile, lastName: null });
    useAuthStore.getState().rehydrate();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().profileCompleted).toBe(false);
  });

  it('stays a guest when no token is stored', () => {
    jest.mocked(storage.getAccessToken).mockReturnValue(undefined);
    jest.mocked(storage.getUserProfile).mockReturnValue(profile);
    useAuthStore.getState().rehydrate();
    expect(useAuthStore.getState()).toMatchObject(GUEST);
  });
});

describe('logout', () => {
  it('wipes the session, avatar and notification choices even when the server call fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockLogout.mockRejectedValue(new Error('offline'));
    useAuthStore.getState().setAuth(verified());
    useProfileStore.getState().setAvatar(5);
    useNotificationSettingsStore.getState().setTopic('offers', false);

    await useAuthStore.getState().logout();

    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(storage.clearAuthData).toHaveBeenCalledTimes(1);
    expect(queryClient.clear).toHaveBeenCalledTimes(1);
    expect(useProfileStore.getState().avatarId).toBe(DEFAULT_AVATAR_ID);
    expect(useNotificationSettingsStore.getState().prefs).toEqual(
      DEFAULT_NOTIFICATION_PREFS,
    );
    expect(useAuthStore.getState()).toMatchObject({
      isAuthenticated: false,
      user: null,
      accessToken: null,
      refreshToken: null,
      isFirstLaunch: false,
    });
    warn.mockRestore();
  });
});

describe('clearSession — the device-only sign-out', () => {
  it('signs out on this device without calling the server', () => {
    useAuthStore.getState().setAuth(verified());

    useAuthStore.getState().clearSession();

    expect(mockLogout).not.toHaveBeenCalled();
    expect(storage.clearAuthData).toHaveBeenCalledTimes(1);
    expect(queryClient.clear).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState()).toMatchObject({
      isAuthenticated: false,
      user: null,
      accessToken: null,
      refreshToken: null,
    });
  });
});

describe('session handlers for the HTTP client', () => {
  it('registers handlers that read and replace the in-memory tokens', () => {
    const { registered } = jest.requireMock('../src/lib/api/session') as {
      registered: { current?: SessionHandlers };
    };
    const handlers = registered.current!;
    useAuthStore.getState().setAuth(verified());

    expect(handlers.getAccessToken()).toBe('access');
    expect(handlers.getRefreshToken()).toBe('refresh');

    handlers.onRefreshed({ accessToken: 'a2', refreshToken: 'r2' });
    expect(useAuthStore.getState().accessToken).toBe('a2');
    expect(useAuthStore.getState().refreshToken).toBe('r2');
    expect(storage.setAccessToken).toHaveBeenCalledWith('a2');
    expect(storage.setRefreshToken).toHaveBeenCalledWith('r2');

    handlers.onExpired();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
