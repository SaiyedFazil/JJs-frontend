/**
 * The location flow's states, from what Android and the geolocation library
 * report. React Native's PermissionsAndroid answers each request with
 * 'granted', 'denied' or 'never_ask_again' (blocked: only Settings can turn
 * it back on), and a coarse-only grant is Android 12's "approximate".
 */

export type AndroidPermissionResult = 'granted' | 'denied' | 'never_ask_again';

export interface PermissionState {
  granted: boolean;
  /** Only approximate location: the customer should move the map to their spot. */
  approximate: boolean;
  /** Android won't show the prompt again. */
  blocked: boolean;
}

export const fromAndroidResults = (
  fine: AndroidPermissionResult,
  coarse: AndroidPermissionResult,
): PermissionState => {
  const granted = fine === 'granted' || coarse === 'granted';
  return {
    granted,
    approximate: granted && fine !== 'granted',
    blocked:
      !granted && (fine === 'never_ask_again' || coarse === 'never_ask_again'),
  };
};

export type PositionFailure = 'denied' | 'services-off' | 'timeout' | 'failed';

/**
 * @react-native-community/geolocation's error codes: 1 PERMISSION_DENIED,
 * 2 POSITION_UNAVAILABLE (on Android, the phone's location is off),
 * 3 TIMEOUT.
 */
export const fromPositionError = (code: number): PositionFailure => {
  switch (code) {
    case 1:
      return 'denied';
    case 2:
      return 'services-off';
    case 3:
      return 'timeout';
    default:
      return 'failed';
  }
};
