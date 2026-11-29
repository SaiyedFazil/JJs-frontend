import {
  createPhotoWindow,
  isNear,
} from '../src/components/pages/menu/hooks/use-photo-window';

describe('isNear (one viewport above and below what is visible)', () => {
  it('is true on screen', () => {
    expect(isNear(0, 100, 0, 800)).toBe(true);
  });

  it('looks one screen ahead, and no further', () => {
    // Visible 0–800; near reaches down to 1600.
    expect(isNear(1599, 100, 0, 800)).toBe(true);
    expect(isNear(1601, 100, 0, 800)).toBe(false);
  });

  it('keeps one screen behind', () => {
    // Visible 1000–1800; near reaches up to 200.
    expect(isNear(0, 201, 1000, 800)).toBe(true);
    expect(isNear(0, 199, 1000, 800)).toBe(false);
  });

  it('is never near before the viewport has been measured', () => {
    expect(isNear(0, 100, 0, 0)).toBe(false);
  });
});

describe('createPhotoWindow', () => {
  it('loads a row once its group brings it near, and keeps it after scrolling away', () => {
    const window = createPhotoWindow();
    window.setViewport(0, 800);
    window.setGroupTop('30', 3000);
    window.setRow('6', '30', 0, 120);
    expect(window.isLoaded('6')).toBe(false);

    window.setViewport(2500, 800);
    expect(window.isLoaded('6')).toBe(true);

    window.setViewport(0, 800);
    expect(window.isLoaded('6')).toBe(true);
  });

  it('loads a row whose group moves up (sections above removed) without the row reporting again', () => {
    const window = createPhotoWindow();
    window.setViewport(0, 800);
    window.setGroupTop('30', 5000);
    window.setRow('6', '30', 40, 120);
    expect(window.isLoaded('6')).toBe(false);

    window.setGroupTop('30', 300); // Pure Veg emptied the sections above
    expect(window.isLoaded('6')).toBe(true);
  });

  it('waits for its group top before deciding', () => {
    const window = createPhotoWindow();
    window.setViewport(0, 800);
    window.setRow('6', '30', 0, 120);
    expect(window.isLoaded('6')).toBe(false);
    window.setGroupTop('30', 0);
    expect(window.isLoaded('6')).toBe(true);
  });

  it('notifies subscribers only when a row first loads, not on every scroll', () => {
    const window = createPhotoWindow();
    const listener = jest.fn();
    window.subscribe(listener);
    window.setGroupTop('30', 0);
    window.setRow('6', '30', 0, 120);
    window.setViewport(0, 800);
    expect(listener).toHaveBeenCalledTimes(1);

    window.setViewport(10, 800);
    window.setViewport(20, 800);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('stops notifying after unsubscribe', () => {
    const window = createPhotoWindow();
    const listener = jest.fn();
    const unsubscribe = window.subscribe(listener);
    unsubscribe();
    window.setViewport(0, 800);
    window.setGroupTop('30', 0);
    window.setRow('6', '30', 0, 120);
    expect(listener).not.toHaveBeenCalled();
  });

  it('removeRow keeps the loaded state, so a dish seen once loads at once in search', () => {
    const window = createPhotoWindow();
    window.setViewport(0, 800);
    window.setGroupTop('30', 0);
    window.setRow('6', '30', 0, 120);
    window.removeRow('6');
    expect(window.isLoaded('6')).toBe(true);
  });
});
