import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ProductDetailScreen } from '@/components/pages/product-detail/ProductDetailScreen';
import { MyOrdersScreen } from '@/components/pages/my-orders/MyOrdersScreen';
import { OrderDetailScreen } from '@/components/pages/order-detail/OrderDetailScreen';
import { CartScreen } from '@/components/pages/cart/CartScreen';
import { SettingsScreen } from '@/components/pages/profile/settings/SettingsScreen';
import { NotificationSettingsScreen } from '@/components/pages/profile/settings/notification-settings/NotificationSettingsScreen';
import { AddressesScreen } from '@/components/pages/addresses/AddressesScreen';
import { AddressFormScreen } from '@/components/pages/addresses/address-form/AddressFormScreen';
import { LocationPickerScreen } from '@/components/pages/addresses/location-picker/LocationPickerScreen';
import type { MainStackParamList } from '@/types/navigation.types';
import { MainTabNavigator } from './MainTabNavigator';

const Stack = createNativeStackNavigator<MainStackParamList>();

/**
 * The signed-in app. The tabs are its first screen; anything pushed on top of
 * them — a dish's page, the cart, order history — covers the tab bar, with no
 * per-route hiding.
 *
 * Screens slide, as the sign-in flow does — never the platform default. On
 * Android 12 and below, react-native-screens 4.30's default pop (a fade and
 * shrink drawn above the stack) can leave the popped screen's empty
 * container over the screen beneath: a grey veil over Home after going back.
 */
export const MainNavigator = () => (
  <Stack.Navigator
    screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
  >
    <Stack.Screen name="Tabs" component={MainTabNavigator} />
    <Stack.Screen name="ProductDetail" component={ProductDetailScreen} />
    <Stack.Screen name="Cart" component={CartScreen} />
    <Stack.Screen name="MyOrders" component={MyOrdersScreen} />
    <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
    <Stack.Screen name="Settings" component={SettingsScreen} />
    <Stack.Screen
      name="NotificationSettings"
      component={NotificationSettingsScreen}
    />
    <Stack.Screen name="Addresses" component={AddressesScreen} />
    <Stack.Screen name="AddressForm" component={AddressFormScreen} />
    <Stack.Screen name="LocationPicker" component={LocationPickerScreen} />
  </Stack.Navigator>
);
