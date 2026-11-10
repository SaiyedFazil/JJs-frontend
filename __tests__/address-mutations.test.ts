const mockApi = {
  list: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  makeDefault: jest.fn(),
  remove: jest.fn(),
};
// Read lazily: the mocked modules load (during the imports below) before
// this file's own constants are initialised.
jest.mock('../src/lib/api/address/address-api', () => ({
  get addressApi() {
    return mockApi;
  },
}));

const mockCache = {
  getCachedAddresses: jest.fn(),
  setCachedAddresses: jest.fn(),
  /** Bumped by every sign-out (clearAuthData). */
  epoch: 0,
};
jest.mock('../src/lib/storage', () => ({
  getCachedAddresses: () => mockCache.getCachedAddresses(),
  setCachedAddresses: (list: unknown) => mockCache.setCachedAddresses(list),
  sessionEpoch: () => mockCache.epoch,
}));

import { MutationObserver, QueryClient } from '@tanstack/react-query';
import {
  ADDRESSES_KEY,
  addressListQuery,
  createAddressOptions,
  fetchAddresses,
  makeDefaultOptions,
  removeAddressOptions,
  withDefault,
  withSaved,
  withoutAddress,
} from '../src/lib/address-mutations';
import type { Address } from '../src/types/address.types';
import { home, moms, office } from '../test-utils/address-fixtures';

const ids = (list: Address[] | undefined) => list?.map(a => a.id);
const defaults = (list: Address[] | undefined) =>
  list?.filter(a => a.isDefault).map(a => a.id);

/** Resolve or reject a mocked API call when the test says so. */
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

let client: QueryClient;
beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => client.clear());

describe('cache transforms', () => {
  it('withDefault flags only the chosen address and moves it first', () => {
    const next = withDefault([home, office, moms], 3);
    expect(ids(next)).toEqual([3, 1, 2]);
    expect(defaults(next)).toEqual([3]);
  });

  it('withoutAddress passes a removed default to the next address', () => {
    const next = withoutAddress([home, office, moms], 1);
    expect(ids(next)).toEqual([2, 3]);
    expect(defaults(next)).toEqual([2]);
  });

  it('withoutAddress leaves the default alone when removing another', () => {
    const next = withoutAddress([home, office, moms], 2);
    expect(ids(next)).toEqual([1, 3]);
    expect(defaults(next)).toEqual([1]);
  });

  it('withSaved replaces an address where it stands', () => {
    const renamed = { ...office, flat: '5th Floor' };
    const next = withSaved([home, office, moms], renamed);
    expect(ids(next)).toEqual([1, 2, 3]);
    expect(next[1].flat).toBe('5th Floor');
  });

  it('withSaved puts a new default first and unflags the old one', () => {
    const next = withSaved([home, office], { ...moms, id: 9, isDefault: true });
    expect(ids(next)).toEqual([9, 1, 2]);
    expect(defaults(next)).toEqual([9]);
  });

  it('withSaved puts a new address right after the default', () => {
    const next = withSaved([home, office], { ...moms, id: 9 });
    expect(ids(next)).toEqual([1, 9, 2]);
  });

  it('withSaved starts an empty list', () => {
    expect(ids(withSaved([], moms))).toEqual([3]);
  });
});

describe('make default', () => {
  it('flips the cache at once and rolls back on failure', async () => {
    client.setQueryData(ADDRESSES_KEY, [home, office]);
    const call = deferred<Address>();
    mockApi.makeDefault.mockReturnValue(call.promise);

    new MutationObserver(client, makeDefaultOptions(client))
      .mutate(2)
      .catch(() => {});
    await flush();

    const optimistic = client.getQueryData<Address[]>(ADDRESSES_KEY);
    expect(ids(optimistic)).toEqual([2, 1]);
    expect(defaults(optimistic)).toEqual([2]);

    call.reject(new Error('offline'));
    await flush();

    expect(client.getQueryData(ADDRESSES_KEY)).toEqual([home, office]);
  });
});

describe('delete', () => {
  it('removes at once and restores on failure', async () => {
    client.setQueryData(ADDRESSES_KEY, [home, office]);
    const call = deferred<void>();
    mockApi.remove.mockReturnValue(call.promise);

    new MutationObserver(client, removeAddressOptions(client))
      .mutate(1)
      .catch(() => {});
    await flush();

    const optimistic = client.getQueryData<Address[]>(ADDRESSES_KEY);
    expect(ids(optimistic)).toEqual([2]);
    expect(defaults(optimistic)).toEqual([2]);

    call.reject(new Error('offline'));
    await flush();

    expect(client.getQueryData(ADDRESSES_KEY)).toEqual([home, office]);
  });
});

describe('create', () => {
  it("writes the server's copy into the cache", async () => {
    client.setQueryData(ADDRESSES_KEY, [home]);
    mockApi.create.mockResolvedValue({ ...office, isDefault: true });

    await new MutationObserver(client, createAddressOptions(client)).mutate(
      {} as never,
    );

    const next = client.getQueryData<Address[]>(ADDRESSES_KEY);
    expect(ids(next)).toEqual([2, 1]);
    expect(defaults(next)).toEqual([2]);
  });
});

describe('after sign-out', () => {
  it('does not cache a list that arrives after the customer signed out', async () => {
    const call = deferred<Address[]>();
    mockApi.list.mockReturnValue(call.promise);

    const fetching = fetchAddresses();
    mockCache.epoch += 1; // signed out while the request was in flight
    call.resolve([home]);
    await fetching;

    expect(mockCache.setCachedAddresses).not.toHaveBeenCalled();
  });

  it('does not put a rolled-back list back after sign-out', async () => {
    client.setQueryData(ADDRESSES_KEY, [home, office]);
    const call = deferred<Address>();
    mockApi.makeDefault.mockReturnValue(call.promise);

    new MutationObserver(client, makeDefaultOptions(client))
      .mutate(2)
      .catch(() => {});
    await flush();

    client.clear();
    mockCache.epoch += 1;
    call.reject(new Error('offline'));
    await flush();

    expect(client.getQueryData(ADDRESSES_KEY)).toBeUndefined();
  });

  it("does not write a saved address into the next customer's list", async () => {
    const call = deferred<Address>();
    mockApi.create.mockReturnValue(call.promise);

    const saving = new MutationObserver(
      client,
      createAddressOptions(client),
    ).mutate({} as never);
    await flush();
    client.clear();
    mockCache.epoch += 1;
    call.resolve(office);
    await saving;

    expect(client.getQueryData(ADDRESSES_KEY)).toBeUndefined();
  });
});

describe('the list query', () => {
  it('caches the list for the next launch', async () => {
    mockApi.list.mockResolvedValue([home]);

    await expect(fetchAddresses()).resolves.toEqual([home]);

    expect(mockCache.setCachedAddresses).toHaveBeenCalledWith([home]);
  });

  it('starts from the cached list, marked stale', () => {
    mockCache.getCachedAddresses.mockReturnValue([home]);
    const options = addressListQuery();

    expect(options.initialDataUpdatedAt).toBe(0);
    expect((options.initialData as () => Address[] | undefined)()).toEqual([
      home,
    ]);
  });
});
