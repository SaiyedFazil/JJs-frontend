/**
 * A Places search session token: a UUID v4, sent with every autocomplete in
 * one search and with the final place lookup, so Google bills the search as
 * one session rather than per keystroke.
 *
 * Hermes has no crypto.randomUUID. The token is not a secret — it only groups
 * requests for billing — so Math.random is acceptable here.
 */
export const newSessionToken = (): string =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    // x: any hex digit; y: the RFC 4122 variant, 8 to b.
    const value =
      char === 'x'
        ? Math.floor(Math.random() * 16)
        : 8 + Math.floor(Math.random() * 4);
    return value.toString(16);
  });
