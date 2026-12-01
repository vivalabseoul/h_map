import { describe, expect, it } from 'vitest';
import {
  findNearby,
  nearbyStudioCandidates,
  resolveNearbyForStudio,
  resolveNearbyStudiosForEvent,
} from '../nearby';

const TODAY = '2026-12-01';

// Seoul City Hall. Latitude steps of 0.009 deg are about 1 km.
const origin = { lat: 37.5665, lng: 126.978 };
const km = (n: number) => ({ lat: origin.lat + n * 0.009, lng: origin.lng });

const event = (id: string, distanceKm: number, date: string, status?: 'active' | 'inactive') => ({
  id,
  date,
  status,
  ...km(distanceKm),
});
const studio = (id: string, distanceKm: number, extra: Record<string, unknown> = {}) => ({
  id,
  status: 'active',
  isPrivate: false,
  ...km(distanceKm),
  ...extra,
});

describe('findNearby', () => {
  it('keeps only places inside the radius, closest first', () => {
    const items = [studio('far', 20), studio('near', 2), studio('mid', 8)];
    const result = findNearby(origin, items, { radiusKm: 10 });
    expect(result.map((r) => r.item.id)).toEqual(['near', 'mid']);
  });

  it('ignores places without usable coordinates', () => {
    const items = [{ id: 'bad', lat: NaN, lng: NaN }, studio('ok', 1)];
    expect(findNearby(origin, items, { radiusKm: 10 }).map((r) => r.item.id)).toEqual(['ok']);
  });

  it('returns nothing when the origin has no coordinates', () => {
    expect(findNearby({ lat: NaN, lng: NaN }, [studio('a', 1)], { radiusKm: 10 })).toEqual([]);
  });
});

describe('resolveNearbyForStudio (studio page)', () => {
  it('shows events within 10 km when there are some', () => {
    const result = resolveNearbyForStudio({
      origin,
      events: [event('e1', 3, '2026-12-05'), event('e2', 25, '2026-12-05')],
      studios: [studio('s1', 2)],
      today: TODAY,
    });
    expect(result.kind).toBe('events');
    if (result.kind === 'events') {
      expect(result.radiusKm).toBe(10);
      expect(result.items.map((r) => r.item.id)).toEqual(['e1']);
    }
  });

  it('widens to 30 km when no event is within 10 km', () => {
    const result = resolveNearbyForStudio({
      origin,
      events: [event('e-far', 25, '2026-12-05')],
      studios: [studio('s1', 2)],
      today: TODAY,
    });
    expect(result.kind).toBe('events');
    if (result.kind === 'events') {
      expect(result.radiusKm).toBe(30);
      expect(result.items.map((r) => r.item.id)).toEqual(['e-far']);
    }
  });

  it('falls back to nearby studios when there is no event within 30 km', () => {
    const result = resolveNearbyForStudio({
      origin,
      events: [event('e-too-far', 80, '2026-12-05')],
      studios: [studio('s1', 5), studio('s2', 12)],
      today: TODAY,
    });
    expect(result.kind).toBe('studios');
    if (result.kind === 'studios') {
      expect(result.radiusKm).toBe(30);
      expect(result.items.map((r) => r.item.id)).toEqual(['s1', 's2']);
    }
  });

  it('hides the section when nothing is nearby at all', () => {
    const result = resolveNearbyForStudio({
      origin,
      events: [event('e-too-far', 80, '2026-12-05')],
      studios: [studio('s-too-far', 90)],
      today: TODAY,
    });
    expect(result.kind).toBe('none');
  });

  it('never suggests ended or switched-off events', () => {
    const result = resolveNearbyForStudio({
      origin,
      events: [event('ended', 1, '2026-11-20 ~ 2026-11-25'), event('off', 1, '2026-12-05', 'inactive')],
      studios: [],
      today: TODAY,
    });
    expect(result.kind).toBe('none');
  });

  it('puts limited-time events before permanent ones, then the closest first', () => {
    const result = resolveNearbyForStudio({
      origin,
      events: [
        event('permanent-close', 1, '상시'),
        event('limited-far', 8, '2026-12-05 ~ 2026-12-07'),
        event('limited-close', 2, '2026-12-03'),
        event('year-round', 3, '2026-01-01 ~ 2026-12-31'),
      ],
      studios: [],
      today: TODAY,
    });
    expect(result.kind).toBe('events');
    if (result.kind === 'events') {
      expect(result.items.map((r) => r.item.id)).toEqual(['limited-close', 'limited-far', 'permanent-close', 'year-round']);
    }
  });

  it('does not drop a limited-time event just because four permanent ones are closer', () => {
    const permanents = [1, 2, 3, 4].map((n) => event(`p${n}`, n, '상시'));
    const result = resolveNearbyForStudio({
      origin,
      events: [...permanents, event('limited', 9, '2026-12-05')],
      studios: [],
      today: TODAY,
    });
    expect(result.kind).toBe('events');
    if (result.kind === 'events') expect(result.items[0].item.id).toBe('limited');
  });

  it('ranks fallback studios with a bookable class first, then by distance, ignoring the current studio', () => {
    const result = resolveNearbyForStudio({
      origin,
      events: [],
      studios: [studio('self', 0), studio('close-no-class', 1), studio('mid-class', 6), studio('far-class', 20)],
      excludeStudioId: 'self',
      bookableStudioIds: new Set(['mid-class', 'far-class']),
      today: TODAY,
    });
    expect(result.kind).toBe('studios');
    if (result.kind === 'studios') {
      expect(result.items.map((r) => r.item.id)).toEqual(['mid-class', 'far-class', 'close-no-class']);
    }
  });

  it('skips private or inactive studios', () => {
    const result = resolveNearbyForStudio({
      origin,
      events: [],
      studios: [studio('private', 1, { isPrivate: true }), studio('pending', 2, { status: 'pending' }), studio('ok', 3)],
      today: TODAY,
    });
    expect(result.kind).toBe('studios');
    if (result.kind === 'studios') expect(result.items.map((r) => r.item.id)).toEqual(['ok']);
  });

  it('respects the item limit', () => {
    const events = [1, 2, 3, 4, 5, 6].map((n) => event(`e${n}`, n, '2026-12-05'));
    const result = resolveNearbyForStudio({ origin, events, studios: [], today: TODAY, limit: 4 });
    expect(result.kind === 'events' && result.items.length).toBe(4);
  });
});

describe('resolveNearbyStudiosForEvent (event page)', () => {
  it('uses 10 km first and lists studios with a bookable class first', () => {
    const result = resolveNearbyStudiosForEvent({
      origin,
      studios: [studio('no-class', 1), studio('class', 7), studio('far', 25)],
      bookableStudioIds: new Set(['class']),
    });
    expect(result?.radiusKm).toBe(10);
    expect(result?.items.map((r) => r.item.id)).toEqual(['class', 'no-class']);
  });

  it('widens to 30 km when no studio is within 10 km', () => {
    const result = resolveNearbyStudiosForEvent({ origin, studios: [studio('far', 25)] });
    expect(result?.radiusKm).toBe(30);
    expect(result?.items.map((r) => r.item.id)).toEqual(['far']);
  });

  it('returns null (section hidden) when there is no studio within 30 km', () => {
    expect(resolveNearbyStudiosForEvent({ origin, studios: [studio('very-far', 120)] })).toBeNull();
  });

  it('orders by distance while the class lookup has not arrived yet', () => {
    const result = resolveNearbyStudiosForEvent({
      origin,
      studios: [studio('b', 5), studio('a', 2)],
      bookableStudioIds: null,
    });
    expect(result?.items.map((r) => r.item.id)).toEqual(['a', 'b']);
  });
});

describe('nearbyStudioCandidates', () => {
  it('lists the studios worth a class lookup: within 30 km, listable, not the page itself', () => {
    const result = nearbyStudioCandidates(
      origin,
      [studio('self', 0), studio('a', 5), studio('far', 40), studio('private', 3, { isPrivate: true })],
      { excludeId: 'self' },
    );
    expect(result.map((w) => w.id)).toEqual(['a']);
  });
});
