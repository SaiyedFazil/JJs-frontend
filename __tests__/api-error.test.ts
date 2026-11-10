import {
  errorMessage,
  errorStatus,
  isRetryable,
  validationErrors,
} from '../src/lib/api/api-error';

/** What api-client rejects with: the Axios error spread, plus the server's message. */
const rejected = (
  status?: number,
  data?: unknown,
  message = 'Request failed',
) => ({
  message,
  ...(status === undefined ? {} : { response: { status, data } }),
});

describe('errorStatus', () => {
  it('reads the HTTP status of a rejected request', () => {
    expect(errorStatus(rejected(429))).toBe(429);
  });

  it('is undefined when there was no response', () => {
    expect(errorStatus(new Error('x'))).toBeUndefined();
    expect(errorStatus(rejected())).toBeUndefined();
  });
});

describe('errorMessage', () => {
  it("prefers the server's message", () => {
    const message =
      'Too many address lookups. Please wait a moment and try again.';
    expect(errorMessage(rejected(429, {}, message), 'x')).toBe(message);
  });

  it('falls back when there is no message', () => {
    expect(errorMessage({}, 'Fallback')).toBe('Fallback');
    expect(errorMessage(null, 'Fallback')).toBe('Fallback');
  });
});

describe('isRetryable', () => {
  it('retries when there was no response, and on server errors', () => {
    expect(isRetryable({})).toBe(true);
    expect(isRetryable(rejected(503))).toBe(true);
  });

  it('never retries a client error', () => {
    expect(isRetryable(rejected(422))).toBe(false);
    expect(isRetryable(rejected(429))).toBe(false);
    expect(isRetryable(rejected(404))).toBe(false);
  });
});

describe('validationErrors', () => {
  it("maps a 400's errors[] to each property's first message", () => {
    const error = rejected(400, {
      status: 'fail',
      message: 'Validation failed',
      errors: [
        {
          property: 'latitude',
          constraints: {
            isDefined: 'Latitude is required: pin the address on the map',
          },
        },
      ],
    });
    expect(validationErrors(error)).toEqual({
      latitude: 'Latitude is required: pin the address on the map',
    });
  });

  it('is empty for anything but a 400', () => {
    expect(
      validationErrors(rejected(422, { message: 'Pin this address' })),
    ).toEqual({});
  });
});
