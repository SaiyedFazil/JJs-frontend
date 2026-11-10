import { shouldRetryQuery } from '../src/lib/query-client';

describe('shouldRetryQuery', () => {
  it('retries a dropped connection or a server error, twice', () => {
    expect(shouldRetryQuery(0, {})).toBe(true);
    expect(shouldRetryQuery(1, { response: { status: 502 } })).toBe(true);
  });

  it('stops after two retries', () => {
    expect(shouldRetryQuery(2, {})).toBe(false);
  });

  it('never retries a client error', () => {
    expect(shouldRetryQuery(0, { response: { status: 404 } })).toBe(false);
    expect(shouldRetryQuery(0, { response: { status: 429 } })).toBe(false);
  });
});
