import type {
  CompositeNavigationProp,
  NavigatorScreenParams,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { Coordinates, LocationSource, PickedPlace } from './address.types';

/** Where the address list was opened from: it goes back there with its toast. */
export type AddressesOrigin = 'home' | 'menu' | 'cart' | 'profile';

/** Where the map picker opens. */
export type PickerStart =
  /** Try a silent GPS fix; the kitchen-centred fallback if there is none. */
  | { kind: 'device' }
  /** "Enter address manually": the fallback centre, no GPS. */
  | { kind: 'fallback' }
  /** A fix the caller already has, from "Use current location". */
  | { kind: 'fix'; at: Coordinates; approximate: boolean }
  /** The form's current spot, from its Change: pinned and looked up again. */
  | { kind: 'pin'; at: Coordinates; source: LocationSource };

/**
 * Every navigator's param list, in one place. Screens import their types
 * from here — never from a navigator file — so the routing layer (src/app/)
 * stays the only thing that knows how screens are wired together.
 */

/** Signed-out flow: Splash → Login → OtpVerification. */
export type AuthStackParamList = {
  Splash: undefined;
  /** Initial route, so it may arrive with no params at all. */
  Login: { prefillPhone?: string } | undefined;
  OtpVerification: { phone: string; authToken: string };
};

/**
 * The Profile tab's own stack.
 *
 * `ProfileMain` takes an optional `toast` param: Edit Profile navigates back
 * with it after a successful save, so the confirmation appears on the screen
 * the change is visible on rather than on the one being dismissed.
 */
export type ProfileStackParamList = {
  ProfileMain: { toast?: string } | undefined;
  EditProfile: undefined;
};

/**
 * Signed-in bottom tabs. Home and Menu take an optional `toast`: the address
 * list goes back to them with "Delivering to …" (shown by useRouteToast).
 */
export type MainTabParamList = {
  Home: { toast?: string } | undefined;
  Menu: { toast?: string } | undefined;
  Favourites: undefined;
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined;
};

/**
 * The app's root stack (RootNavigator). Exactly one of these is mounted at a
 * time, chosen by the session — never more than one, so nothing navigates
 * between them; auth state does.
 */
export type AppStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined;
  CompleteProfile: undefined;
  Main: NavigatorScreenParams<MainStackParamList> | undefined;
};

/**
 * The signed-in app: the tabs, plus the screens that open over them and so
 * cover the tab bar.
 */
export type MainStackParamList = {
  Tabs: NavigatorScreenParams<MainTabParamList> | undefined;
  /**
   * A dish's full page, opened from any list that shows dishes. `lineId` is
   * set when it is opened from a cart line's Edit: the page starts on that
   * line's choices, and changing them offers to update the line.
   */
  ProductDetail: { dishId: string; lineId?: string };
  /**
   * Review & pay, opened from every cart bar and the dish page's "In cart".
   * `toast` arrives from the address list or form ("Delivering to …").
   */
  Cart: { toast?: string } | undefined;
  /**
   * The saved-address list. `from` is where it goes back to after "Deliver
   * to …"; `toast` arrives from the form ("Address saved").
   */
  Addresses: { from: AddressesOrigin; toast?: string };
  /**
   * Add (no `addressId`) or edit an address. `picked` is a spot confirmed on
   * the map picker, with its lookup: an add opens with one, and the form's
   * Change brings a new one back.
   */
  AddressForm: { addressId?: number; picked?: PickedPlace } | undefined;
  /**
   * Choosing the spot on a full map, with search, a fixed pin and "Confirm &
   * proceed". Every add starts here, and confirming opens the form; from the
   * form's Change (`returnTo: 'form'`) confirming goes back to that form.
   * `focusSearch` opens it with the search field ready to type.
   */
  LocationPicker:
    | { start?: PickerStart; focusSearch?: boolean; returnTo?: 'form' }
    | undefined;
  /** Order history & reorder, opened from the Profile tab's "My Orders" row. */
  MyOrders: undefined;
  /** One order's receipt, opened from a card in My Orders. */
  OrderDetail: { orderId: string };
  /** Notification preferences and account deletion, from the Profile tab. */
  Settings: undefined;
  /** Which notifications the customer wants, opened from Settings. */
  NotificationSettings: undefined;
};

/**
 * What a tab screen's `useNavigation` returns: its own tab routes, plus the
 * root stack's, which `navigate` reaches by bubbling up.
 */
export type MainTabNavigationProp<T extends keyof MainTabParamList> =
  CompositeNavigationProp<
    BottomTabNavigationProp<MainTabParamList, T>,
    NativeStackNavigationProp<MainStackParamList>
  >;

/**
 * What a screen inside the Profile tab's stack gets: its own stack's routes,
 * plus the Main stack's (MyOrders, ProductDetail), reached by bubbling up —
 * so the Profile rows can push a Main-stack screen over the whole tab bar.
 */
export type ProfileNavigationProp<T extends keyof ProfileStackParamList> =
  CompositeNavigationProp<
    NativeStackNavigationProp<ProfileStackParamList, T>,
    NativeStackNavigationProp<MainStackParamList>
  >;
