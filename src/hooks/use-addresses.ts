import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addressListQuery,
  createAddressOptions,
  makeDefaultOptions,
  removeAddressOptions,
  updateAddressOptions,
} from '@/lib/address-mutations';

/** The customer's saved addresses: cached on the device, refetched on open. */
export const useAddresses = () => useQuery(addressListQuery());

/**
 * The four changes to the list. Make-default and remove update the screen at
 * once and roll back on failure; create and update wait for the server.
 */
export const useAddressMutations = () => {
  const client = useQueryClient();
  return {
    makeDefault: useMutation(makeDefaultOptions(client)),
    remove: useMutation(removeAddressOptions(client)),
    create: useMutation(createAddressOptions(client)),
    update: useMutation(updateAddressOptions(client)),
  };
};
