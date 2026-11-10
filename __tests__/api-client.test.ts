/**
 * Session renewal in the HTTP client.
 *
 * The backend's access token lasts 15 minutes and its refresh token works
 * once: a second use of the same refresh token makes the server end every
 * session the customer has. So an expired token must be renewed exactly once,
 * however many requests notice at the same time, and the request retried.
 */
jest.mock('react-native-config', () => ({
  __esModule: true,
  default: { API_URL: 'https://api.test/api' },
}));
jest.mock('../src/lib/storage', () => ({
  getAccessToken: jest.fn(),
  getRefreshToken: jest.fn(),
  setAccessToken: jest.fn(),
  setRefreshToken: jest.fn(),
  clearAuthData: jest.fn(),
}));

import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import apiClient from '../src/lib/api/api-client';
import { registerSession } from '../src/lib/api/session';

type Reply = { status: number; data?: unknown; network?: boolean };

const calls: InternalAxiosRequestConfig[] = [];
let route: (config: InternalAxiosRequestConfig) => Reply;

apiClient.defaults.adapter = async config => {
  calls.push(config);
  const reply = route(config);
  if (reply.network) {
    throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  }
  const response = {
    status: reply.status,
    data: reply.data,
    headers: {},
    config,
    statusText: '',
  };
  if (reply.status >= 400) {
    throw new AxiosError(
      'Request failed',
      'ERR_BAD_REQUEST',
      config,
      null,
      response as never,
    );
  }
  return response;
};

const handlers = {
  getAccessToken: jest.fn((): string | undefined => 'old'),
  getRefreshToken: jest.fn((): string | undefined => 'r1'),
  onRefreshed: jest.fn(),
  onExpired: jest.fn(),
};

const REFRESH = '/user/auth/refresh-token';

const expired: Reply = {
  status: 401,
  data: {
    status: false,
    message: 'Access token has expired',
    data: { code: 'ACCESS_TOKEN_EXPIRED' },
  },
};

const renewed: Reply = {
  status: 200,
  data: {
    status: true,
    message: 'Token refreshed successfully',
    data: { accessToken: 'new', refreshToken: 'r2' },
  },
};

/** The server: renews on the refresh path, accepts only the new token. */
const byToken = (config: InternalAxiosRequestConfig): Reply => {
  if (config.url === REFRESH) return renewed;
  return config.headers.Authorization === 'Bearer new'
    ? { status: 200, data: { ok: true } }
    : expired;
};

const count = (url: string) => calls.filter(c => c.url === url).length;

beforeEach(() => {
  calls.length = 0;
  jest.clearAllMocks();
  registerSession(handlers);
});

describe('api-client session renewal', () => {
  it('renews an expired token once and retries with the new one', async () => {
    route = byToken;

    await expect(
      apiClient.get('/user/address/all-addresses'),
    ).resolves.toMatchObject({ data: { ok: true } });

    expect(calls.map(c => c.url)).toEqual([
      '/user/address/all-addresses',
      REFRESH,
      '/user/address/all-addresses',
    ]);
    expect(JSON.parse(calls[1].data)).toEqual({ refreshToken: 'r1' });
    expect(handlers.onRefreshed).toHaveBeenCalledWith({
      accessToken: 'new',
      refreshToken: 'r2',
    });
  });

  it('shares one renewal between requests that fail together', async () => {
    route = byToken;

    await Promise.all([
      apiClient.get('/a'),
      apiClient.get('/b'),
      apiClient.get('/c'),
    ]);

    expect(count(REFRESH)).toBe(1);
  });

  it('sends a POST once before the renewal and once after', async () => {
    route = byToken;

    await apiClient.post('/user/address', { name: 'x' });

    expect(count('/user/address')).toBe(2);
  });

  it('never renews a request that brought its own Authorization', async () => {
    route = () => expired;

    await expect(
      apiClient.post(
        '/user/auth/verify-otp',
        { otp: '1' },
        { headers: { Authorization: 'Bearer pre' } },
      ),
    ).rejects.toMatchObject({ message: 'Access token has expired' });

    expect(count(REFRESH)).toBe(0);
    expect(handlers.onExpired).not.toHaveBeenCalled();
  });

  it('signs out when the renewal is refused', async () => {
    route = config =>
      config.url === REFRESH
        ? { status: 401, data: { message: 'Refresh token has been revoked' } }
        : expired;

    await expect(apiClient.get('/a')).rejects.toBeDefined();

    expect(handlers.onExpired).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the renewal gets no response', async () => {
    route = config =>
      config.url === REFRESH ? { status: 0, network: true } : expired;

    await expect(apiClient.get('/a')).rejects.toMatchObject({
      message: 'Network Error',
    });

    expect(handlers.onExpired).not.toHaveBeenCalled();
  });

  it('does not renew a retried request a second time', async () => {
    route = config => (config.url === REFRESH ? renewed : expired);

    await expect(apiClient.get('/a')).rejects.toBeDefined();

    expect(count(REFRESH)).toBe(1);
    expect(handlers.onExpired).toHaveBeenCalledTimes(1);
  });

  it('signs out on any other 401 to a session request', async () => {
    route = () => ({
      status: 401,
      data: {
        message: 'Invalid authorization token',
        data: { code: 'INVALID_TOKEN' },
      },
    });

    await expect(apiClient.get('/a')).rejects.toBeDefined();

    expect(count(REFRESH)).toBe(0);
    expect(handlers.onExpired).toHaveBeenCalledTimes(1);
  });

  it('signs out without calling the server when there is no refresh token', async () => {
    handlers.getRefreshToken.mockReturnValueOnce(undefined);
    route = () => expired;

    await expect(apiClient.get('/a')).rejects.toBeDefined();

    expect(count(REFRESH)).toBe(0);
    expect(handlers.onExpired).toHaveBeenCalledTimes(1);
  });
});
