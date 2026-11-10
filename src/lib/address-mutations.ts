import {
  queryOptions,
  type MutationOptions,
  type QueryClient,
} from '@tanstack/react-query';
import { addressApi } from '@/lib/api/address/address-api';
import {
  getCachedAddresses,
  sessionEpoch,
  setCachedAddresses,
} from '@/lib/storage';
import type { Address, AddressPatch, NewAddress } from '@/types/address.types';

/**
 * The address list as server state: one query, and the four mutations that
 * change it. Plain functions rather than hooks, so the cache behaviour is
 * testable without rendering; src/hooks/use-addresses.ts wraps them.
 */

export const ADDRESSES_KEY = ['addresses'] as const;

/** What an optimistic mutation snapshots, to put back if the server says no. */
export interface ListSnapshot {
  previous: Address[] | undefined;
  /** The session it started in: after a sign-out, nothing is put back. */
  epoch: number;
}

/** The session a save started in. */
export interface SessionContext {
  epoch: number;
}

/**
 * Fetches the list and keeps a copy for the next launch's first paint —
 * unless the customer signed out while it was on its way.
 */
export const fetchAddresses = async (): Promise<Address[]> => {
  const started = sessionEpoch();
  const list = await addressApi.list();
  if (sessionEpoch() === started) setCachedAddresses(list);
  return list;
};

/**
 * Starts from the copy saved last time, marked as already stale, so the
 * header and Cart paint at once and the list still refetches immediately.
 */
export const addressListQuery = () =>
  queryOptions({
    queryKey: ADDRESSES_KEY,
    queryFn: fetchAddresses,
    initialData: getCachedAddresses,
    initialDataUpdatedAt: 0,
  });

/** The chosen address becomes the only default and moves first, as the server orders it. */
export const withDefault = (list: Address[], id: number): Address[] => {
  const chosen = list.find(a => a.id === id);
  if (!chosen) return list;
  return [
    { ...chosen, isDefault: true },
    ...list.filter(a => a.id !== id).map(a => ({ ...a, isDefault: false })),
  ];
};

/**
 * Removes an address. A removed default passes to the first remaining one —
 * the most recently updated, which is the one the server will choose.
 */
export const withoutAddress = (list: Address[], id: number): Address[] => {
  const removed = list.find(a => a.id === id);
  const rest = list.filter(a => a.id !== id);
  if (!removed?.isDefault || rest.length === 0) return rest;
  return rest.map((a, index) => ({ ...a, isDefault: index === 0 }));
};

/**
 * Puts the server's copy of a saved address into the list: in place if it
 * was there, first if it is the new default, otherwise right after the
 * default (it is the most recently updated).
 */
export const withSaved = (list: Address[], saved: Address): Address[] => {
  if (list.some(a => a.id === saved.id)) {
    const replaced = list.map(a => (a.id === saved.id ? saved : a));
    return saved.isDefault ? withDefault(replaced, saved.id) : replaced;
  }
  if (saved.isDefault) {
    return [saved, ...list.map(a => ({ ...a, isDefault: false }))];
  }
  const at = list[0]?.isDefault ? 1 : 0;
  return [...list.slice(0, at), saved, ...list.slice(at)];
};

/** Snapshot, then show the change before the server answers. */
const optimistic =
  (client: QueryClient, change: (list: Address[], id: number) => Address[]) =>
  async (id: number): Promise<ListSnapshot> => {
    const epoch = sessionEpoch();
    await client.cancelQueries({ queryKey: ADDRESSES_KEY });
    const previous = client.getQueryData<Address[]>(ADDRESSES_KEY);
    if (previous) {
      client.setQueryData<Address[]>(ADDRESSES_KEY, change(previous, id));
    }
    return { previous, epoch };
  };

const rollback =
  (client: QueryClient) =>
  (_error: unknown, _id: number, snapshot: ListSnapshot | undefined) => {
    if (snapshot?.previous && sessionEpoch() === snapshot.epoch) {
      client.setQueryData(ADDRESSES_KEY, snapshot.previous);
    }
  };

/** The server may move the default on any change, so every mutation ends with a refetch. */
const refetch = (client: QueryClient) => () =>
  client.invalidateQueries({ queryKey: ADDRESSES_KEY });

/** "Deliver to …": optimistic, because the list closes before the server answers. */
export const makeDefaultOptions = (
  client: QueryClient,
): MutationOptions<Address, unknown, number, ListSnapshot> => ({
  mutationFn: id => addressApi.makeDefault(id),
  onMutate: optimistic(client, withDefault),
  onError: rollback(client),
  onSettled: refetch(client),
  meta: { errorTitle: "Couldn't change your delivery address" },
});

export const removeAddressOptions = (
  client: QueryClient,
): MutationOptions<void, unknown, number, ListSnapshot> => ({
  mutationFn: id => addressApi.remove(id),
  onMutate: optimistic(client, withoutAddress),
  onError: rollback(client),
  onSettled: refetch(client),
  meta: { errorTitle: "Couldn't delete the address" },
});

/** Notes the session a save starts in. */
const startSession = (): SessionContext => ({ epoch: sessionEpoch() });

/**
 * Not optimistic: the form waits, so it can show the server's field errors.
 * A save that lands after sign-out isn't written into the next customer's list.
 */
const writeSaved =
  (client: QueryClient) =>
  (
    saved: Address,
    _variables: unknown,
    context: SessionContext | undefined,
  ) => {
    if (context && sessionEpoch() !== context.epoch) return;
    client.setQueryData<Address[]>(ADDRESSES_KEY, list =>
      withSaved(list ?? [], saved),
    );
  };

export const createAddressOptions = (
  client: QueryClient,
): MutationOptions<Address, unknown, NewAddress, SessionContext> => ({
  mutationFn: address => addressApi.create(address),
  onMutate: startSession,
  onSuccess: writeSaved(client),
  // Also after a failure with no response: the server may have saved it.
  onSettled: refetch(client),
});

export const updateAddressOptions = (
  client: QueryClient,
): MutationOptions<
  Address,
  unknown,
  { id: number; patch: AddressPatch },
  SessionContext
> => ({
  mutationFn: ({ id, patch }) => addressApi.update(id, patch),
  onMutate: startSession,
  onSuccess: writeSaved(client),
  onSettled: refetch(client),
});
