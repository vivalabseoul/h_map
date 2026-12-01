// ==========================================
// "Nearby" rule — the single definition used by every "good places to explore together" section.
//
//  - Distance: straight-line (Haversine) distance between the two places' coordinates.
//  - Radius:   only places within NEARBY_RADIUS_KM count as nearby; nothing is added to fill the list.
//  - Order:    closest first; places at the same distance keep the order they were given in.
//  - Limit:    at most NEARBY_LIMIT places are shown.
// Ended events are filtered out by the caller (see isEventVisible in eventStatus.ts).
// ==========================================
import { getDistanceKm } from './distance';
import type { Locale } from '@/types';

export const NEARBY_RADIUS_KM = 10;
export const NEARBY_LIMIT = 4;

export interface NearbyResult<T> {
  item: T;
  distanceKm: number;
}

const isCoord = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function findNearby<T extends { lat: number; lng: number }>(
  origin: { lat: number; lng: number },
  items: T[],
  options: { radiusKm?: number; limit?: number } = {},
): NearbyResult<T>[] {
  const radiusKm = options.radiusKm ?? NEARBY_RADIUS_KM;
  const limit = options.limit ?? NEARBY_LIMIT;
  if (!isCoord(origin.lat) || !isCoord(origin.lng)) return [];

  return items
    .filter((item) => isCoord(item.lat) && isCoord(item.lng))
    .map((item) => ({ item, distanceKm: getDistanceKm(origin.lat, origin.lng, item.lat, item.lng) }))
    .filter((result) => result.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

const RADIUS_NOTE: Record<Locale, (km: number) => string> = {
  ko: (km) => `반경 ${km}km 이내`,
  en: (km) => `Within ${km} km`,
  ja: (km) => `半径${km}km以内`,
  zh: (km) => `${km}公里范围内`,
};

export const nearbyRadiusNote = (locale: Locale): string => (RADIUS_NOTE[locale] || RADIUS_NOTE.en)(NEARBY_RADIUS_KM);
