import { useCallback, useEffect } from 'react';
import {
  CommonActions,
  useNavigation,
  useRoute,
  type NavigationProp,
  type ParamListBase,
} from '@react-navigation/native';

/**
 * Shows this route's `toast` param once, then clears it — so a confirmation
 * appears on the screen the change is visible on, and doesn't fire again the
 * next time that screen is focused. (ProfileMain's pattern for Edit Profile.)
 */
export const useRouteToast = (show: (message: string) => void): void => {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const route = useRoute();
  const toast = (route.params as { toast?: string } | undefined)?.toast;

  useEffect(() => {
    if (!toast) return;
    show(toast);
    navigation.setParams({ toast: undefined });
  }, [navigation, show, toast]);
};

/**
 * Goes back to the previous screen in this stack with a `toast` for it. Only
 * for a screen whose predecessor is in the same stack (the form over the list
 * or the Cart); the list itself returns to tabs through its own origin.
 */
export const useGoBackWithToast = (): ((message: string) => void) => {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();

  return useCallback(
    (message: string) => {
      const state = navigation.getState();
      const previous = state?.routes[state.index - 1];
      if (previous) {
        navigation.dispatch({
          ...CommonActions.setParams({ toast: message }),
          source: previous.key,
        });
      }
      navigation.goBack();
    },
    [navigation],
  );
};
