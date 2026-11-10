import {
  fromAndroidResults,
  fromPositionError,
} from '../src/lib/location-permission';

describe('fromAndroidResults', () => {
  it('is precise when fine location is granted', () => {
    expect(fromAndroidResults('granted', 'granted')).toEqual({
      granted: true,
      approximate: false,
      blocked: false,
    });
  });

  it('is approximate when only coarse location is granted', () => {
    expect(fromAndroidResults('denied', 'granted')).toEqual({
      granted: true,
      approximate: true,
      blocked: false,
    });
  });

  it('can be asked again after a plain denial', () => {
    expect(fromAndroidResults('denied', 'denied')).toEqual({
      granted: false,
      approximate: false,
      blocked: false,
    });
  });

  it('is blocked once Android will not ask again', () => {
    expect(fromAndroidResults('never_ask_again', 'denied').blocked).toBe(true);
    expect(
      fromAndroidResults('never_ask_again', 'never_ask_again').blocked,
    ).toBe(true);
  });
});

describe('fromPositionError', () => {
  it('names the geolocation error codes', () => {
    expect(fromPositionError(1)).toBe('denied');
    expect(fromPositionError(2)).toBe('services-off');
    expect(fromPositionError(3)).toBe('timeout');
    expect(fromPositionError(5)).toBe('failed');
  });
});
