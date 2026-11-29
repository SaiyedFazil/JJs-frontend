import { useQuery } from '@tanstack/react-query';
import { menuQuery, menuSnapshotQuery } from '@/lib/menu-query';

/** The real menu — categories and dishes — cached on the device, refetched on open. */
export const useMenu = () => useQuery(menuQuery());

/** The same menu, read without ever fetching: for screens the Menu opens. */
export const useMenuSnapshot = () => useQuery(menuSnapshotQuery());
