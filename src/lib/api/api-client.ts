import axios, {
  AxiosInstance,
  AxiosError,
  InternalAxiosRequestConfig,
} from 'axios';
import Config from 'react-native-config';
import { ENDPOINTS } from '@/lib/api/endpoints';
import { session } from '@/lib/api/session';
import type { ApiResponse, TokenPair } from '@/types/api.types';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Never attach the session's token to this request, and never renew it. */
    skipSession?: boolean;
    /** Set by the client when it attached the session's token. */
    usesSession?: boolean;
    /** Already retried once after a renewal; a second 401 ends the session. */
    sessionRetried?: boolean;
  }
}

/**
 * The app's one Axios instance:
 * 1. Base URL from the environment.
 * 2. The signed-in session's token on every request that doesn't bring its
 *    own (the OTP calls send a pre-verify token instead).
 * 3. Session renewal: the backend's access token lasts 15 minutes, so a 401
 *    ACCESS_TOKEN_EXPIRED is renewed once and the request retried.
 * 4. Every rejection carries the server's `message`.
 */
const apiClient: AxiosInstance = axios.create({
  baseURL: Config.API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

/** The shape every caller catches: the Axios error, with the server's message. */
const normalise = (error: AxiosError) => ({
  ...error,
  message:
    (error.response?.data as { message?: string } | undefined)?.message ||
    error.message ||
    'Something went wrong',
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (config.skipSession || config.headers.Authorization) {
    return config;
  }
  const token = session().getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
    config.usesSession = true;
  }
  return config;
});

/** There is no session to renew: no refresh token, or none came back. */
class SessionEnded extends Error {}

const renew = async (): Promise<string> => {
  const refreshToken = session().getRefreshToken();
  if (!refreshToken) {
    throw new SessionEnded('No refresh token');
  }
  const response = await apiClient.post<ApiResponse<TokenPair>>(
    ENDPOINTS.AUTH.REFRESH_TOKEN,
    { refreshToken },
    { skipSession: true },
  );
  const tokens = response.data?.data;
  if (!tokens?.accessToken || !tokens?.refreshToken) {
    throw new SessionEnded('Renewal returned no tokens');
  }
  session().onRefreshed(tokens);
  return tokens.accessToken;
};

/**
 * One renewal at a time. A refresh token works once: the server treats a
 * second use as theft and ends every session the customer has, so requests
 * that fail together must wait for the same renewal rather than start their own.
 */
let renewal: Promise<string> | null = null;
const renewOnce = (): Promise<string> => {
  renewal ??= renew().finally(() => {
    renewal = null;
  });
  return renewal;
};

/** The server refused the renewal, or there was nothing to renew with. */
const wasRefused = (error: unknown): boolean =>
  error instanceof SessionEnded ||
  Boolean((error as { response?: unknown } | null)?.response);

apiClient.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const config = error.config;
    if (
      error.response?.status !== 401 ||
      !config?.usesSession ||
      config.skipSession
    ) {
      return Promise.reject(normalise(error));
    }

    const code = (
      error.response.data as { data?: { code?: string } } | undefined
    )?.data?.code;

    if (code === 'ACCESS_TOKEN_EXPIRED' && !config.sessionRetried) {
      let token: string;
      try {
        token = await renewOnce();
      } catch (renewalError) {
        if (wasRefused(renewalError)) {
          session().onExpired();
          return Promise.reject(normalise(error));
        }
        // No response (offline, a timeout): the session may still be good,
        // so it is kept and this request fails like any network error.
        return Promise.reject(renewalError);
      }
      config.sessionRetried = true;
      config.headers.Authorization = `Bearer ${token}`;
      return apiClient(config);
    }

    session().onExpired();
    return Promise.reject(normalise(error));
  },
);

export default apiClient;
