import { useCallback, useMemo, useRef, useState } from 'react';
import { useAppToast } from '@/hooks/use-app-toast';
import {
  useDeviceLocation,
  type Fix,
  type LocationOutcome,
} from '@/hooks/use-device-location';
import type { SheetVariant } from '../components/LocationPermissionSheet';

export interface LocationFlow {
  /** Find the device: at once if allowed, otherwise through the sheet. */
  start: () => void;
  /** Opens the sheet on its own: a silent attempt already found it needed. */
  prompt: (variant: SheetVariant) => void;
  /** A fix is being found (the sheet's own Allow shows its spinner there). */
  isLocating: boolean;
  /** Props for LocationPermissionSheet while it is open, else null. */
  sheet: {
    variant: SheetVariant;
    isBusy: boolean;
    onPrimary: () => void;
    onManual: () => void;
    onClose: () => void;
  } | null;
}

/**
 * "Use current location" and "Locate me": the explanation sheet, Android's
 * prompt, and the blocked and location-off dead ends, shared by the list and
 * the map picker. `onManual` is "Enter address manually".
 */
export const useLocationFlow = ({
  onFix,
  onManual,
}: {
  onFix: (fix: Fix) => void;
  onManual: () => void;
}): LocationFlow => {
  const device = useDeviceLocation();
  const toast = useAppToast();
  const [variant, setVariant] = useState<SheetVariant | null>(null);
  const [isBusy, setBusy] = useState(false);

  const close = useCallback(() => {
    setVariant(null);
    setBusy(false);
  }, []);

  const couldNotLocate = useCallback(() => {
    toast.warning(
      "We couldn't find your location",
      'Move the map to your exact spot.',
    );
    onManual();
  }, [onManual, toast]);

  /** What an outcome does, wherever in the flow it arrives. */
  const settle = useCallback(
    (outcome: LocationOutcome) => {
      switch (outcome.kind) {
        case 'fix':
          close();
          onFix(outcome.fix);
          return;
        case 'ask':
        case 'blocked':
        case 'services-off':
          setBusy(false);
          setVariant(outcome.kind);
          return;
        case 'denied':
          close();
          return;
        case 'failed':
          close();
          couldNotLocate();
      }
    },
    [close, couldNotLocate, onFix],
  );

  // A fix can take ten seconds indoors (high accuracy times out first): the
  // trigger shows a spinner meanwhile, and a second tap is ignored.
  const [isLocating, setLocating] = useState(false);
  const locating = useRef(false);

  const start = useCallback(() => {
    if (locating.current) return;
    locating.current = true;
    setLocating(true);
    const done = () => {
      locating.current = false;
      setLocating(false);
    };
    device.locate().then(
      outcome => {
        done();
        settle(outcome);
      },
      () => {
        done();
        couldNotLocate();
      },
    );
  }, [couldNotLocate, device, settle]);

  const sheet = useMemo(() => {
    if (!variant) return null;
    return {
      variant,
      isBusy,
      onPrimary: () => {
        if (variant === 'ask') {
          setBusy(true);
          device.requestAndLocate().then(settle, () => {
            close();
            couldNotLocate();
          });
        } else if (variant === 'blocked') {
          device.openAppSettings();
          close();
        } else {
          device.openLocationSettings();
          close();
        }
      },
      onManual: () => {
        close();
        onManual();
      },
      onClose: close,
    };
  }, [close, couldNotLocate, device, isBusy, onManual, settle, variant]);

  const prompt = useCallback((next: SheetVariant) => {
    setBusy(false);
    setVariant(next);
  }, []);

  return { start, prompt, isLocating, sheet };
};
