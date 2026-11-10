import React, { useEffect, useRef } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient, registerMutationErrorNotifier } from '@/lib/query-client';
import { useAppToast } from '@/hooks/use-app-toast';

/**
 * Server state for the whole app. Must sit inside HeroUINativeProvider: a
 * failed make-default or delete is announced with the app's toast, because
 * the screen that started it has usually closed by then.
 */
export const QueryProvider = ({ children }: { children: React.ReactNode }) => {
  const toast = useAppToast();
  // useAppToast returns a fresh object each render; the notifier reads the
  // latest through a ref so it is registered once, not on every render.
  const latest = useRef(toast);
  latest.current = toast;

  useEffect(() => {
    registerMutationErrorNotifier((title, message) =>
      latest.current.error(title, message),
    );
    return () => registerMutationErrorNotifier(null);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};
