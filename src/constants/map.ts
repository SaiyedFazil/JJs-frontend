/**
 * The address map's numbers (spec: the address form and location flow).
 */

/**
 * Where the map opens with no GPS fix and no saved pin: the kitchen. Every
 * deliverable address is within 5 km of it. Only a starting view —
 * whether we deliver somewhere is always the server's answer.
 */
export const FALLBACK_CENTER = {
  latitude: 22.9931559,
  longitude: 72.5219789,
} as const;

/** Street level: about 400 m across. */
export const STREET_DELTA = 0.004;

/**
 * Area level, about 5 km across: the picker's opening view when there is no
 * spot to show yet, so no single place looks chosen.
 */
export const AREA_DELTA = 0.05;

/** How long the map must be still before the spot is looked up. */
export const LOOKUP_SETTLE_MS = 400;

/** A move shorter than this keeps the last lookup (cost, and 30 lookups a minute). */
export const LOOKUP_MIN_MOVE_M = 10;

/** Typing pause before a place search. */
export const SEARCH_DEBOUNCE_MS = 300;

/** A GPS attempt's limit; a high-accuracy timeout retries once at low accuracy. */
export const GPS_TIMEOUT_MS = 10_000;

/** A fix this recent is good enough. */
export const GPS_MAX_AGE_MS = 60_000;
