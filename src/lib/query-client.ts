import { AppState } from 'react-native';
import {
  MutationCache,
  QueryClient,
  focusManager,
} from '@tanstack/react-query';
import { errorMessage, isRetryable } from '@/lib/api/api-error';

declare module '@tanstack/react-query' {
  interface Register {
    /** A mutation with an errorTitle gets a toast if it fails — even after its screen has closed. */
    mutationMeta: { errorTitle?: string };
  }
}

/**
 * Retries a dropped connection or a server error twice. A 4xx never: it
 * won't change on its own, and a 429 asks the customer to wait.
 */
export const shouldRetryQuery = (failureCount: number, error: unknown) =>
  failureCount < 2 && isRetryable(error);

type MutationErrorNotifier = (title: string, message: string) => void;
let notifyMutationError: MutationErrorNotifier | null = null;

/** QueryProvider points this at the app's toast; null unregisters it. */
export const registerMutationErrorNotifier = (
  notify: MutationErrorNotifier | null,
): void => {
  notifyMutationError = notify;
};

/**
 * The app's one QueryClient (TanStack Query v5). Addresses are its first
 * user; the rest of the API work will reuse it.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetryQuery, staleTime: 30_000 },
    mutations: { retry: false },
  },
  // Make-default and delete are optimistic: the screen that started them is
  // usually gone by the time one fails, so the failure is announced here.
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      const title = mutation.meta?.errorTitle;
      if (title && notifyMutationError) {
        notifyMutationError(title, errorMessage(error, 'Please try again.'));
      }
    },
  }),
});

// React Native has no window focus: coming back to the app counts as focus,
// so a list that went stale in the background refetches on return.
focusManager.setEventListener(handleFocus => {
  const subscription = AppState.addEventListener('change', state =>
    handleFocus(state === 'active'),
  );
  return () => subscription.remove();
});
