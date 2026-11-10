import { useCallback, useEffect, useRef, useState } from 'react';
import { SEARCH_MAX_CHARS, SEARCH_MIN_CHARS } from '@/constants/address-fields';
import { SEARCH_DEBOUNCE_MS } from '@/constants/map';
import { errorMessage } from '@/lib/api/api-error';
import { locationApi } from '@/lib/api/location/location-api';
import { newSessionToken } from '@/lib/session-token';
import type { PickedPlace, PlaceSuggestion } from '@/types/address.types';

export type SearchState =
  | { kind: 'hint' }
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'results'; items: PlaceSuggestion[] }
  | { kind: 'error'; message: string };

/**
 * Search-as-you-type through the backend (spec section 3): nothing under 3
 * characters, 300 ms after the last keystroke, a request in flight cancelled
 * when the next starts, and an older answer never shown over a newer one.
 * One session token covers the typing and the final pick, then is discarded.
 */
export const usePlaceSearch = () => {
  const [query, setQueryState] = useState('');
  const [state, setState] = useState<SearchState>({ kind: 'hint' });

  const token = useRef<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestNo = useRef(0);

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    controller.current?.abort();
  }, []);

  const search = useCallback((input: string) => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const number = ++requestNo.current;
    token.current ??= newSessionToken();
    setState({ kind: 'loading' });

    locationApi.autocomplete(input, token.current, request.signal).then(
      items => {
        if (number !== requestNo.current) return;
        setState(items.length ? { kind: 'results', items } : { kind: 'empty' });
      },
      error => {
        if (number !== requestNo.current || request.signal.aborted) return;
        setState({
          kind: 'error',
          message: errorMessage(error, "Couldn't search right now"),
        });
      },
    );
  }, []);

  const setQuery = useCallback(
    (next: string) => {
      const text = next.slice(0, SEARCH_MAX_CHARS);
      setQueryState(text);
      if (text.length > 0) token.current ??= newSessionToken();

      cancel();
      const input = text.trim();
      if (input.length < SEARCH_MIN_CHARS) {
        requestNo.current += 1; // an answer still on its way is now stale
        setState({ kind: 'hint' });
        return;
      }
      timer.current = setTimeout(() => search(input), SEARCH_DEBOUNCE_MS);
    },
    [cancel, search],
  );

  const retry = useCallback(() => {
    const input = query.trim();
    if (input.length >= SEARCH_MIN_CHARS) search(input);
  }, [query, search]);

  /** The picked place's pin and address; ends this search session. */
  const pick = useCallback(
    async (suggestion: PlaceSuggestion): Promise<PickedPlace> => {
      cancel();
      const lookup = await locationApi.place(
        suggestion.placeId,
        token.current ?? undefined,
      );
      token.current = null;
      return { lookup, name: suggestion.primaryText };
    },
    [cancel],
  );

  useEffect(() => cancel, [cancel]);

  return { query, setQuery, state, retry, pick };
};
