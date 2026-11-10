import { useMemo } from 'react';
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { GPS_MAX_AGE_MS, GPS_TIMEOUT_MS } from '@/constants/map';
import {
  fromAndroidResults,
  fromPositionError,
  type AndroidPermissionResult,
} from '@/lib/location-permission';
import type { Coordinates } from '@/types/address.types';

/** A device position, and whether Android gave only an approximate one. */
export interface Fix {
  at: Coordinates;
  approximate: boolean;
}

export type LocationOutcome =
  | { kind: 'fix'; fix: Fix }
  /** Not allowed yet, and the system prompt can still be shown. */
  | { kind: 'ask' }
  /** Not allowed, and only Settings can change that. */
  | { kind: 'blocked' }
  /** The phone's location is switched off. */
  | { kind: 'services-off' }
  /** The customer said no to the prompt. */
  | { kind: 'denied' }
  | { kind: 'failed' };

const FINE = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
const COARSE = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;

// The flow asks for permission itself, after its own explanation sheet.
Geolocation.setRNConfiguration({
  skipPermissionRequests: true,
  locationProvider: 'auto',
});

/**
 * Android reports "never ask again" only in a request's answer; once seen,
 * the flow goes straight to the Settings sheet for the rest of the session.
 */
let blockedThisSession = false;

const currentPosition = (highAccuracy: boolean) =>
  new Promise<{ latitude: number; longitude: number }>((resolve, reject) =>
    Geolocation.getCurrentPosition(
      position => resolve(position.coords),
      error => reject(error),
      {
        enableHighAccuracy: highAccuracy,
        timeout: GPS_TIMEOUT_MS,
        maximumAge: GPS_MAX_AGE_MS,
      },
    ),
  );

/**
 * A fix: high accuracy first, and once more at low accuracy if that times
 * out — indoors, high accuracy often never answers, while the network
 * position arrives at once.
 */
const getFix = async (approximate: boolean): Promise<LocationOutcome> => {
  const fix = (coords: { latitude: number; longitude: number }) =>
    ({
      kind: 'fix',
      fix: {
        at: { latitude: coords.latitude, longitude: coords.longitude },
        approximate,
      },
    }) as const;

  const failure = (error: unknown): LocationOutcome => {
    const reason = fromPositionError((error as { code?: number })?.code ?? 0);
    if (reason === 'services-off') return { kind: 'services-off' };
    if (reason === 'denied') return { kind: 'ask' };
    return { kind: 'failed' };
  };

  try {
    return fix(await currentPosition(true));
  } catch (error) {
    if (
      fromPositionError((error as { code?: number })?.code ?? 0) !== 'timeout'
    ) {
      return failure(error);
    }
  }
  try {
    return fix(await currentPosition(false));
  } catch (error) {
    return failure(error);
  }
};

const locate = async (): Promise<LocationOutcome> => {
  if (Platform.OS !== 'android') {
    return getFix(false);
  }
  const [fine, coarse] = await Promise.all([
    PermissionsAndroid.check(FINE),
    PermissionsAndroid.check(COARSE),
  ]);
  if (!fine && !coarse) {
    return { kind: blockedThisSession ? 'blocked' : 'ask' };
  }
  return getFix(!fine);
};

const requestAndLocate = async (): Promise<LocationOutcome> => {
  if (Platform.OS !== 'android') {
    const allowed = await new Promise<boolean>(resolve =>
      Geolocation.requestAuthorization(
        () => resolve(true),
        () => resolve(false),
      ),
    );
    return allowed ? getFix(false) : { kind: 'blocked' };
  }
  const results = await PermissionsAndroid.requestMultiple([FINE, COARSE]);
  const permission = fromAndroidResults(
    results[FINE] as AndroidPermissionResult,
    results[COARSE] as AndroidPermissionResult,
  );
  if (permission.blocked) {
    blockedThisSession = true;
    return { kind: 'blocked' };
  }
  if (!permission.granted) return { kind: 'denied' };
  return getFix(permission.approximate);
};

const openAppSettings = () => {
  Linking.openSettings().catch(() => {});
};

const openLocationSettings = () => {
  if (Platform.OS === 'android') {
    Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(
      openAppSettings,
    );
  } else {
    openAppSettings();
  }
};

/**
 * The device's position, and the permission states around it. `locate`
 * never shows a prompt; `requestAndLocate` is for after the customer has
 * read the app's own explanation and tapped "Allow location access".
 */
export const useDeviceLocation = () =>
  useMemo(
    () => ({ locate, requestAndLocate, openAppSettings, openLocationSettings }),
    [],
  );
