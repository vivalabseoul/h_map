// ==========================================
// "Today's course": the page's place plus the nearby places, as numbered stops on a map.
// There is no routing service behind this: the stops are ordered by "nearest next", and the walking/transit
// route itself is left to the Google / Naver map links built here.
// ==========================================
import { getDistanceKm } from './distance';

export type CourseStopKind = 'workshop' | 'event';

export interface CourseStop {
  id: string;
  kind: CourseStopKind;
  name: string;
  lat: number;
  lng: number;
}

export type OrderedStop<T extends CourseStop = CourseStop> = T & {
  /** 1 is the starting place, 2.. follow in visiting order */
  order: number;
  /** Straight-line km from the previous stop */
  legKm: number;
};

/** Start at `origin` (order 1), then always go to the closest stop that has not been visited yet. */
export function orderCourse<T extends CourseStop>(origin: T, stops: T[]): OrderedStop<T>[] {
  const result: OrderedStop<T>[] = [{ ...origin, order: 1, legKm: 0 }];
  const remaining = stops.filter((s) => s.id !== origin.id && Number.isFinite(s.lat) && Number.isFinite(s.lng));
  let current: T = origin;

  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestKm = Infinity;
    remaining.forEach((s, i) => {
      const km = getDistanceKm(current.lat, current.lng, s.lat, s.lng);
      if (km < bestKm) {
        bestKm = km;
        bestIndex = i;
      }
    });
    const [next] = remaining.splice(bestIndex, 1);
    result.push({ ...next, order: result.length + 1, legKm: bestKm });
    current = next;
  }
  return result;
}

const point = (s: { lat: number; lng: number }) => `${s.lat},${s.lng}`;

/** Whole course in Google Maps: first stop to last, the ones between as waypoints (Google allows up to 9). */
export function googleCourseUrl(stops: CourseStop[]): string | null {
  if (stops.length < 2) return null;
  const params = new URLSearchParams({
    api: '1',
    origin: point(stops[0]),
    destination: point(stops[stops.length - 1]),
    travelmode: 'transit',
  });
  const waypoints = stops.slice(1, -1).slice(0, 9).map(point).join('|');
  if (waypoints) params.set('waypoints', waypoints);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** One stop in Google Maps, starting from the visitor's current position. */
export function googleStopUrl(stop: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${point(stop)}`;
}

/** One stop in Naver Map (public transport), starting from the visitor's current position. */
export function naverStopUrl(stop: { lat: number; lng: number; name: string }): string {
  return `https://map.naver.com/p/directions/-/${stop.lng},${stop.lat},${encodeURIComponent(stop.name)}/-/transit`;
}
