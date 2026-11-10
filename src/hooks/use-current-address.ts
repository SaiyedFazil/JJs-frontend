import { useCallback } from 'react';
import { currentAddressOf } from '@/lib/address-format';
import type { CurrentAddress } from '@/types/address.types';
import { useAddresses } from './use-addresses';

/**
 * The address Home, Menu and the Cart deliver to, and whether the kitchen
 * delivers there. `refetch` is the Cart's Retry.
 */
export const useCurrentAddress = (): {
  current: CurrentAddress;
  refetch: () => void;
} => {
  const { data, status, refetch } = useAddresses();
  const retry = useCallback(() => {
    refetch();
  }, [refetch]);
  return { current: currentAddressOf(data, status), refetch: retry };
};
