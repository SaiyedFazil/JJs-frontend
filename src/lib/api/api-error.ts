/**
 * Reading a rejected request.
 *
 * api-client rejects with the Axios error spread into a plain object plus the
 * server's `message`, so callers can't rely on `instanceof AxiosError`. These
 * read that shape defensively: anything else (a thrown Error, null) yields
 * the "no response" answers.
 */

interface Rejection {
  message?: unknown;
  response?: { status?: unknown; data?: unknown };
}

const asRejection = (error: unknown): Rejection =>
  error !== null && typeof error === 'object' ? (error as Rejection) : {};

/** The HTTP status, or undefined when no response came back. */
export const errorStatus = (error: unknown): number | undefined => {
  const status = asRejection(error).response?.status;
  return typeof status === 'number' ? status : undefined;
};

/** The server's message (every backend error has one), else `fallback`. */
export const errorMessage = (error: unknown, fallback: string): string => {
  const message = asRejection(error).message;
  return typeof message === 'string' && message.trim() ? message : fallback;
};

/**
 * Worth trying again by itself: no response (offline, a timeout) or a server
 * error. A 4xx — including 429, which wants the customer to wait — never is.
 */
export const isRetryable = (error: unknown): boolean => {
  const status = errorStatus(error);
  return status === undefined || status >= 500;
};

/**
 * A 400 from the request validator lists `errors: [{ property, constraints }]`.
 * Returns each property's first message, keyed by the wire property name.
 */
export const validationErrors = (error: unknown): Record<string, string> => {
  if (errorStatus(error) !== 400) return {};
  const data = asRejection(error).response?.data as
    | {
        errors?: {
          property?: unknown;
          constraints?: Record<string, unknown>;
        }[];
      }
    | undefined;

  const out: Record<string, string> = {};
  for (const entry of data?.errors ?? []) {
    const first = Object.values(entry.constraints ?? {}).find(
      (value): value is string => typeof value === 'string',
    );
    if (
      typeof entry.property === 'string' &&
      first &&
      !(entry.property in out)
    ) {
      out[entry.property] = first;
    }
  }
  return out;
};
