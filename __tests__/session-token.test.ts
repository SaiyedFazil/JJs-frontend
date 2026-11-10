import { newSessionToken } from '../src/lib/session-token';

describe('newSessionToken', () => {
  it('is a UUID v4', () => {
    expect(newSessionToken()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("fits the backend's session_token rule", () => {
    expect(newSessionToken()).toMatch(/^[A-Za-z0-9_-]{1,36}$/);
  });

  it('is different every time', () => {
    const tokens = new Set(Array.from({ length: 100 }, newSessionToken));
    expect(tokens.size).toBe(100);
  });
});
