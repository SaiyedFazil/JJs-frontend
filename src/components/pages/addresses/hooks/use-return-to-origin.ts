import { useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type {
  AddressesOrigin,
  MainStackParamList,
} from '@/types/navigation.types';

/**
 * Leaves the address list for the screen it was opened from, carrying the
 * toast that screen should show ("Delivering to Office"). Home, Menu and
 * Profile live inside the tabs, so their toast travels as nested params.
 */
export const useReturnToOrigin = (
  from: AddressesOrigin,
): ((toast?: string) => void) => {
  const navigation =
    useNavigation<NativeStackNavigationProp<MainStackParamList, 'Addresses'>>();

  return useCallback(
    (toast?: string) => {
      if (!toast) {
        navigation.goBack();
        return;
      }
      switch (from) {
        case 'cart':
          navigation.navigate('Cart', { toast }, { pop: true });
          return;
        case 'home':
          navigation.navigate(
            'Tabs',
            { screen: 'Home', params: { toast } },
            { pop: true },
          );
          return;
        case 'menu':
          navigation.navigate(
            'Tabs',
            { screen: 'Menu', params: { toast } },
            { pop: true },
          );
          return;
        case 'profile':
          navigation.navigate(
            'Tabs',
            {
              screen: 'Profile',
              params: { screen: 'ProfileMain', params: { toast } },
            },
            { pop: true },
          );
      }
    },
    [from, navigation],
  );
};
