import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type RefObject,
} from 'react';
import { LOOKUP_MIN_MOVE_M, LOOKUP_SETTLE_MS } from '@/constants/map';
import { useDeviceLocation } from '@/hooks/use-device-location';
import { errorMessage } from '@/lib/api/api-error';
import { locationApi } from '@/lib/api/location/location-api';
import {
  needsLookupAt,
  type AddressFormAction,
  type AddressFormState,
} from '@/lib/address-form-state';
import { metersBetween } from '@/lib/geo';
import type {
  Coordinates,
  LocationSource,
  PickedPlace,
} from '@/types/address.types';
import type { PickerStart } from '@/types/navigation.types';
import type { PinMapHandle } from '../components/PinMap';
import {
  useLocationFlow,
  type LocationFlow,
} from '../../hooks/use-location-flow';

/**
 * The map picker's pin and its lookups: where the map opens, looking the
 * spot up once the map settles, Locate me, and applying a search pick. What
 * the spot is stays in the pure address-form-state reducer, the same one the
 * form uses; this owns the map, the timers and the requests.
 */
export const usePinLookup = ({
  stateRef,
  dispatch,
  initialCenter,
  opensZoomedOut,
  start,
}: {
  /** The reducer's latest state, read inside async callbacks. */
  stateRef: RefObject<AddressFormState>;
  dispatch: Dispatch<AddressFormAction>;
  /** The map's opening view, fixed for the life of the screen. */
  initialCenter: Coordinates;
  /** It opens at area level: the first move must zoom in, even to the same spot. */
  opensZoomedOut: boolean;
  start: PickerStart | undefined;
}): {
  mapRef: RefObject<PinMapHandle | null>;
  onMapSettled: (center: Coordinates, isGesture: boolean) => void;
  onDragStart: () => void;
  retryLookup: () => void;
  applyPicked: (place: PickedPlace) => void;
  stopLocating: () => void;
  locateFlow: LocationFlow;
} => {
  const device = useDeviceLocation();
  const mapRef = useRef<PinMapHandle>(null);

  const controller = useRef<AbortController | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The app's own last move: its settle is not a customer drag. */
  const expectedSettle = useRef<Coordinates | null>(null);
  /** The customer has placed the pin themselves: a late GPS fix must not move it. */
  const pinTaken = useRef(false);
  /** The map is still at its zoomed-out opening view. */
  const zoomedOut = useRef(opensZoomedOut);

  const runLookup = useCallback(
    (at: Coordinates) => {
      controller.current?.abort();
      const request = new AbortController();
      controller.current = request;
      dispatch({ type: 'lookupStarted', at });
      locationApi.reverseGeocode(at, request.signal).then(
        lookup => {
          if (!request.signal.aborted) {
            dispatch({ type: 'lookupSucceeded', lookup });
          }
        },
        error => {
          if (!request.signal.aborted) {
            dispatch({
              type: 'lookupFailed',
              at,
              message: errorMessage(error, "Couldn't look up the address"),
            });
          }
        },
      );
    },
    [dispatch],
  );

  /**
   * Sends the settled spot's request once the map has been still for a
   * moment — if the reducer is still waiting on that spot (it put the lookup
   * on hold there when the map settled), so the two never disagree.
   */
  const scheduleLookup = useCallback(
    (at: Coordinates) => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => {
        const { lookup } = stateRef.current;
        if (lookup.status === 'loading' && metersBetween(lookup.at, at) < 1) {
          runLookup(at);
        }
      }, LOOKUP_SETTLE_MS);
    },
    [runLookup, stateRef],
  );

  /**
   * Moves the map to street level there, unless it is already there (its
   * settle wouldn't come).
   */
  const moveTo = useCallback(
    (at: Coordinates) => {
      const current = stateRef.current.pin ?? initialCenter;
      const near = metersBetween(current, at) < LOOKUP_MIN_MOVE_M;
      if (near && !zoomedOut.current) return;
      zoomedOut.current = false;
      expectedSettle.current = at;
      mapRef.current?.moveTo(at);
    },
    [initialCenter, stateRef],
  );

  /** The app places the pin at a real position and looks it up. */
  const place = useCallback(
    (at: Coordinates, source: LocationSource, approximate = false) => {
      // A drag's lookup still waiting to be sent would otherwise land last.
      if (settleTimer.current) clearTimeout(settleTimer.current);
      moveTo(at);
      dispatch({ type: 'pinPlaced', at, source, approximate });
      runLookup(at);
    },
    [dispatch, moveTo, runLookup],
  );

  // Locate me, and the location sheet: the opening fix asks through it too.
  const locateFlow = useLocationFlow({
    onFix: fix => {
      pinTaken.current = true;
      place(fix.at, 'gps', fix.approximate);
    },
    onManual: () => {},
  });
  const { prompt } = locateFlow;

  // Where the map opens.
  // - "Enter address manually": the fallback centre, as a view only. There is
  //   no pin until the customer moves the map, taps Locate me, or searches.
  // - A spot handed over (a fix, the form's current pin): pinned and looked up.
  // - Otherwise a GPS fix, pinned unless the customer has already placed the
  //   pin themselves. Allowed, it is silent; not allowed yet, or with the
  //   phone's location off, the location sheet asks first, as other apps do.
  useEffect(() => {
    const opening = start ?? { kind: 'device' };
    if (opening.kind === 'fix') {
      place(opening.at, 'gps', opening.approximate);
      return;
    }
    if (opening.kind === 'pin') {
      place(opening.at, opening.source);
      return;
    }
    if (opening.kind === 'fallback') return;

    let cancelled = false;
    dispatch({ type: 'locatingStarted' });
    const settle = (fix: { at: Coordinates; approximate: boolean } | null) => {
      if (cancelled) return;
      if (fix && !pinTaken.current) {
        place(fix.at, 'gps', fix.approximate);
        return;
      }
      dispatch({ type: 'locatingEnded' });
    };
    device.locate().then(
      outcome => {
        settle(outcome.kind === 'fix' ? outcome.fix : null);
        if (
          !cancelled &&
          (outcome.kind === 'ask' ||
            outcome.kind === 'blocked' ||
            outcome.kind === 'services-off')
        ) {
          prompt(outcome.kind);
        }
      },
      () => settle(null),
    );
    return () => {
      cancelled = true;
    };
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () => () => {
      controller.current?.abort();
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    [],
  );

  /** A search pick: the map moves there and the picked lookup is applied. */
  const applyPicked = useCallback(
    (picked: PickedPlace) => {
      pinTaken.current = true;
      controller.current?.abort();
      if (settleTimer.current) clearTimeout(settleTimer.current);
      moveTo(picked.lookup.coordinates);
      dispatch({ type: 'placePicked', place: picked });
    },
    [dispatch, moveTo],
  );

  /** A drag began: Save waits, and a late GPS fix must not move the map. */
  const onDragStart = useCallback(() => {
    pinTaken.current = true;
    if (!stateRef.current.dragging) dispatch({ type: 'dragStarted' });
  }, [dispatch, stateRef]);

  const onMapSettled = useCallback(
    (center: Coordinates, isGesture: boolean) => {
      const endDrag = () => {
        if (stateRef.current.dragging) dispatch({ type: 'dragEnded' });
      };
      const expected = expectedSettle.current;
      if (expected && metersBetween(center, expected) < LOOKUP_MIN_MOVE_M) {
        expectedSettle.current = null;
        endDrag();
        return;
      }
      if (!isGesture) {
        endDrag();
        return;
      }
      pinTaken.current = true;
      if (needsLookupAt(stateRef.current, center)) {
        // The old spot's request is stale the moment the map settles here.
        controller.current?.abort();
        scheduleLookup(center);
      }
      dispatch({ type: 'mapMoved', at: center });
    },
    [dispatch, scheduleLookup, stateRef],
  );

  /** "Set it on the map instead": stop waiting, and a late fix won't move the map. */
  const stopLocating = useCallback(() => {
    pinTaken.current = true;
    dispatch({ type: 'locatingEnded' });
  }, [dispatch]);

  const retryLookup = useCallback(() => {
    const pin = stateRef.current.pin;
    if (pin) runLookup(pin);
  }, [runLookup, stateRef]);

  return {
    mapRef,
    onMapSettled,
    onDragStart,
    retryLookup,
    applyPicked,
    stopLocating,
    locateFlow,
  };
};
