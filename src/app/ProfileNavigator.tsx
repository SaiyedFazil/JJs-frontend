import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ProfileScreen } from '@/components/pages/profile/ProfileScreen';
import { EditProfileScreen } from '@/components/pages/profile/edit-profile/EditProfileScreen';
import type { ProfileStackParamList } from '@/types/navigation.types';

const Stack = createNativeStackNavigator<ProfileStackParamList>();

/** The Profile tab's stack. It slides, like MainNavigator — see the reason there. */
export const ProfileNavigator = () => (
  <Stack.Navigator
    screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
  >
    <Stack.Screen name="ProfileMain" component={ProfileScreen} />
    <Stack.Screen name="EditProfile" component={EditProfileScreen} />
  </Stack.Navigator>
);
