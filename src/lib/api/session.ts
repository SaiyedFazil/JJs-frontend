import {
  clearAuthData,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
} from '@/lib/storage';
import type { TokenPair } from '@/types/api.types';

/**
 * How the HTTP client reaches the signed-in session without importing a
 * store: `lib/` may not depend on `store/`, and only `lib/api/` may touch the
 * client. auth.store registers these once at load, so the client reads the
 * in-memory tokens (current even in the tick before setAuth writes MMKV) and
 * can end the session properly when renewal is refused.
 */
export interface SessionHandlers {
  getAccessToken(): string | null | undefined;
  getRefreshToken(): string | null | undefined;
  onRefreshed(tokens: TokenPair): void;
  onExpired(): void;
}

/**
 * Until something registers, the client behaves as it always has: tokens come
 * from MMKV, and an ended session clears what is stored.
 */
const fromStorage: SessionHandlers = {
  getAccessToken,
  getRefreshToken,
  onRefreshed: ({ accessToken, refreshToken }) => {
    setAccessToken(accessToken);
    setRefreshToken(refreshToken);
  },
  onExpired: clearAuthData,
};

let current: SessionHandlers = fromStorage;

export function registerSession(handlers: SessionHandlers): void {
  current = handlers;
}

export function session(): SessionHandlers {
  return current;
}
