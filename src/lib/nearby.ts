// ==========================================
// "Nearby" rules — the single definition behind every "good places to explore together" section.
//
//  - Distance: straight-line (Haversine) distance between two places' coordinates.
//  - Only places inside the radius count; nothing unrelated is added just to fill the list.
//  - Studio page: events within 10 km → else events within 30 km → else nearby studios → else the section is hidden.
//  - Event page:  studios within 10 km → else studios within 30 km → else hidden.
//  - Events:  limited-time events (ongoing / upcoming) come before permanent ones, then closest first.
//  - Studios: studios with a bookable class come before the others, then closest first.
//    Ratings and reviews never influence the order.
//  - Ended events are never included (see isEventVisible in eventStatus.ts).
// ==========================================
import { getDistanceKm } from './distance';
import { getEventStatus, isEventVisible } from './eventStatus';

/** Radii tried in order; change here to tune how far "nearby" reaches. */
export const NEARBY_EVENT_RADII_KM = [10, 30] as const;
export const NEARBY_STUDIO_RADII_KM = [10, 30] as const;
/** Radius used when a studio page has no event to suggest and falls back to other studios. */
export const NEARBY_STUDIO_FALLBACK_RADIUS_KM = 30;
export const NEARBY_LIMIT = 4;

export interface NearbyResult<T> {
  item: T;
  distanceKm: number;
}

interface Coord {
  lat: number;
  lng: number;
}

interface NearbyEvent extends Coord {
  date: string;
  status?: 'active' | 'inactive';
}

interface NearbyStudio extends Coord {
  id: string;
  status?: string;
  isPrivate?: boolean;
}

export type NearbyContent<E, W> =
  | { kind: 'events'; radiusKm: number; items: NearbyResult<E>[] }
  | { kind: 'studios'; radiusKm: number; items: NearbyResult<W>[] }
  | { kind: 'none' };

const isCoord = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Everything inside the radius, closest first. */
export function findNearby<T extends Coord>(
  origin: Coord,
  items: T[],
  options: { radiusKm: number; limit?: number },
): NearbyResult<T>[] {
  if (!isCoord(origin.lat) || !isCoord(origin.lng)) return [];

  const found = items
    .filter((item) => isCoord(item.lat) && isCoord(item.lng))
    .map((item) => ({ item, distanceKm: getDistanceKm(origin.lat, origin.lng, item.lat, item.lng) }))
    .filter((result) => result.distanceKm <= options.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return options.limit === undefined ? found : found.slice(0, options.limit);
}

/** Limited-time events first (they are the ones with a deadline), permanent ones after; each group closest first. */
function rankEvents<E extends NearbyEvent>(
  origin: Coord,
  events: E[],
  radiusKm: number,
  limit: number,
  today?: string,
): NearbyResult<E>[] {
  const group = (e: E) => (getEventStatus(e.date, today) === 'permanent' ? 1 : 0);
  return findNearby(origin, events, { radiusKm })
    .sort((a, b) => group(a.item) - group(b.item) || a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

const isListable = (w: NearbyStudio) => (w.status === undefined || w.status === 'active') && !w.isPrivate;

/** Studios with a bookable class first, then closest first. */
function rankStudios<W extends NearbyStudio>(
  origin: Coord,
  studios: W[],
  radiusKm: number,
  limit: number,
  bookableIds?: ReadonlySet<string> | null,
): NearbyResult<W>[] {
  const group = (w: W) => (bookableIds?.has(w.id) ? 0 : 1);
  return findNearby(origin, studios.filter(isListable), { radiusKm })
    .sort((a, b) => group(a.item) - group(b.item) || a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

/** Studios the page might suggest within the widest radius: used to look up their classes in one query. */
export function nearbyStudioCandidates<W extends NearbyStudio>(
  origin: Coord,
  studios: W[],
  options: { excludeId?: string; radiusKm?: number } = {},
): W[] {
  const radiusKm = options.radiusKm ?? NEARBY_STUDIO_FALLBACK_RADIUS_KM;
  return findNearby(origin, studios.filter((w) => isListable(w) && w.id !== options.excludeId), { radiusKm }).map(
    (r) => r.item,
  );
}

/**
 * What a studio page should show in "good places to explore together".
 * events 10 km → events 30 km → nearby studios (bookable first) → nothing.
 */
export function resolveNearbyForStudio<E extends NearbyEvent, W extends NearbyStudio>(args: {
  origin: Coord;
  events: E[];
  studios: W[];
  excludeStudioId?: string;
  bookableStudioIds?: ReadonlySet<string> | null;
  today?: string;
  limit?: number;
}): NearbyContent<E, W> {
  const limit = args.limit ?? NEARBY_LIMIT;
  const visibleEvents = args.events.filter((e) => isEventVisible(e, args.today));

  for (const radiusKm of NEARBY_EVENT_RADII_KM) {
    const items = rankEvents(args.origin, visibleEvents, radiusKm, limit, args.today);
    if (items.length > 0) return { kind: 'events', radiusKm, items };
  }

  const others = args.studios.filter((w) => w.id !== args.excludeStudioId);
  const items = rankStudios(args.origin, others, NEARBY_STUDIO_FALLBACK_RADIUS_KM, limit, args.bookableStudioIds);
  if (items.length > 0) return { kind: 'studios', radiusKm: NEARBY_STUDIO_FALLBACK_RADIUS_KM, items };

  return { kind: 'none' };
}

/** What an event page should show: nearby studios, 10 km first, then 30 km, bookable ones first. */
export function resolveNearbyStudiosForEvent<W extends NearbyStudio>(args: {
  origin: Coord;
  studios: W[];
  bookableStudioIds?: ReadonlySet<string> | null;
  limit?: number;
}): { radiusKm: number; items: NearbyResult<W>[] } | null {
  const limit = args.limit ?? NEARBY_LIMIT;
  for (const radiusKm of NEARBY_STUDIO_RADII_KM) {
    const items = rankStudios(args.origin, args.studios, radiusKm, limit, args.bookableStudioIds);
    if (items.length > 0) return { radiusKm, items };
  }
  return null;
}
