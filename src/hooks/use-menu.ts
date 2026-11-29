import { useQuery } from '@tanstack/react-query';
import { menuQuery } from '@/lib/menu-query';

/** The real menu — categories and dishes — cached on the device, refetched on open. */
export const useMenu = () => useQuery(menuQuery());
