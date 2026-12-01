import { describe, expect, it } from 'vitest';
import { googleCourseUrl, googleStopUrl, naverStopUrl, orderCourse, type CourseStop } from '../courseRoute';
import { connectionEventKey } from '../connectionEvents';

// Seoul City Hall. Latitude steps of 0.009 deg are about 1 km.
const base = { lat: 37.5665, lng: 126.978 };
const stop = (id: string, km: number, kind: CourseStop['kind'] = 'workshop'): CourseStop => ({
  id,
  kind,
  name: `Place ${id}`,
  lat: base.lat + km * 0.009,
  lng: base.lng,
});

describe('orderCourse', () => {
  it('starts at the origin and always moves to the closest place not yet visited', () => {
    const origin = stop('origin', 0);
    const ordered = orderCourse(origin, [stop('c', 9), stop('a', 2), stop('b', 5)]);
    expect(ordered.map((s) => s.id)).toEqual(['origin', 'a', 'b', 'c']);
    expect(ordered.map((s) => s.order)).toEqual([1, 2, 3, 4]);
  });

  it('measures each leg from the previous stop, not from the origin', () => {
    const ordered = orderCourse(stop('origin', 0), [stop('a', 2), stop('b', 5)]);
    expect(ordered[0].legKm).toBe(0);
    expect(ordered[1].legKm).toBeCloseTo(2, 0);
    expect(ordered[2].legKm).toBeCloseTo(3, 0);
  });

  it('drops the origin if it is also in the list, and places without coordinates', () => {
    const origin = stop('origin', 0);
    const broken = { ...stop('bad', 1), lat: NaN };
    expect(orderCourse(origin, [origin, broken, stop('a', 1)]).map((s) => s.id)).toEqual(['origin', 'a']);
  });

  it('keeps extra fields of the stops', () => {
    const ordered = orderCourse({ ...stop('o', 0), note: 'start' }, [{ ...stop('a', 1), note: 'bookable' }]);
    expect(ordered.map((s) => s.note)).toEqual(['start', 'bookable']);
  });

  it('works with only the origin', () => {
    expect(orderCourse(stop('o', 0), []).map((s) => s.id)).toEqual(['o']);
  });
});

describe('direction links', () => {
  it('builds a Google course link: first stop to last, the ones between as waypoints', () => {
    const url = googleCourseUrl([stop('a', 0), stop('b', 1), stop('c', 2)]);
    expect(url).toContain('https://www.google.com/maps/dir/?');
    const params = new URL(url as string).searchParams;
    expect(params.get('origin')).toBe(`${base.lat},${base.lng}`);
    expect(params.get('destination')).toContain(',');
    expect(params.get('waypoints')?.split('|').length).toBe(1);
  });

  it('has no course link for a single place', () => {
    expect(googleCourseUrl([stop('a', 0)])).toBeNull();
  });

  it('keeps at most nine waypoints', () => {
    const many = Array.from({ length: 14 }, (_, i) => stop(`s${i}`, i));
    const params = new URL(googleCourseUrl(many) as string).searchParams;
    expect(params.get('waypoints')?.split('|').length).toBe(9);
  });

  it('builds single-stop links for Google and Naver', () => {
    const s = stop('a', 1);
    expect(googleStopUrl(s)).toContain('destination=');
    expect(naverStopUrl({ ...s, name: '공방 A' })).toContain(encodeURIComponent('공방 A'));
  });
});

describe('connectionEventKey (one report per visit)', () => {
  const id1 = '11111111-1111-1111-1111-111111111111';
  const id2 = '22222222-2222-2222-2222-222222222222';

  it('is the same for the same event on the same places', () => {
    const a = connectionEventKey({ type: 'nearby_click', from: { kind: 'event', id: id1 }, to: { kind: 'workshop', id: id2 }, locale: 'ko' });
    const b = connectionEventKey({ type: 'nearby_click', from: { kind: 'event', id: id1 }, to: { kind: 'workshop', id: id2 }, locale: 'en' });
    expect(a).toBe(b);
  });

  it('differs by direction, target and type', () => {
    const base = { type: 'nearby_click' as const, from: { kind: 'event' as const, id: id1 }, to: { kind: 'workshop' as const, id: id2 }, locale: 'ko' };
    const reverse = { ...base, from: { kind: 'workshop' as const, id: id2 }, to: { kind: 'event' as const, id: id1 } };
    const other = { ...base, type: 'course_map_directions' as const };
    expect(new Set([connectionEventKey(base), connectionEventKey(reverse), connectionEventKey(other)]).size).toBe(3);
  });
});
