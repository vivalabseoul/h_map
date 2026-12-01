'use client';
import { useEffect, useMemo, useState } from 'react';
import type { FleaMarket, Workshop } from '@/types';
import { getFleaMarkets, getWorkshops } from '@/lib/database';
import { getBookableWorkshopIds } from '@/lib/nearbyData';
import {
  nearbyStudioCandidates,
  resolveNearbyForStudio,
  resolveNearbyStudiosForEvent,
  type NearbyContent,
  type NearbyResult,
} from '@/lib/nearby';

/** Loads the studios once; the events are loaded only by the hook that needs them. */
function useStudios(): Workshop[] {
  const [studios, setStudios] = useState<Workshop[]>([]);
  useEffect(() => {
    let cancelled = false;
    getWorkshops().then((list) => {
      if (!cancelled) setStudios(list);
    });
    return () => { cancelled = true; };
  }, []);
  return studios;
}

/** Which of the candidate studios have a bookable class (looked up in one query, only when there is something to look up). */
function useBookableIds(candidates: Workshop[]): ReadonlySet<string> | null {
  const [result, setResult] = useState<{ key: string; ids: Set<string> } | null>(null);
  const key = useMemo(() => candidates.map((w) => w.id).sort().join(','), [candidates]);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    getBookableWorkshopIds(key.split(',')).then((ids) => {
      if (!cancelled) setResult({ key, ids });
    });
    return () => { cancelled = true; };
  }, [key]);

  return result && result.key === key ? result.ids : null;
}

/** Studio page: events 10 km → events 30 km → nearby studios → nothing. */
export function useNearbyForStudio(workshop: Workshop): {
  content: NearbyContent<FleaMarket, Workshop>;
  bookableIds: ReadonlySet<string> | null;
} {
  const [events, setEvents] = useState<FleaMarket[]>([]);
  const studios = useStudios();

  useEffect(() => {
    let cancelled = false;
    getFleaMarkets().then((list) => {
      if (!cancelled) setEvents(list);
    });
    return () => { cancelled = true; };
  }, []);

  const origin = useMemo(() => ({ lat: workshop.lat, lng: workshop.lng }), [workshop.lat, workshop.lng]);

  // Studios are only suggested when no event is nearby, so only then do their classes need to be looked up
  const withoutClassInfo = useMemo(
    () => resolveNearbyForStudio({ origin, events, studios, excludeStudioId: workshop.id }),
    [origin, events, studios, workshop.id],
  );
  const candidates = useMemo(
    () => (withoutClassInfo.kind === 'studios' ? nearbyStudioCandidates(origin, studios, { excludeId: workshop.id }) : []),
    [withoutClassInfo.kind, origin, studios, workshop.id],
  );
  const bookableIds = useBookableIds(candidates);

  const content = useMemo(
    () => resolveNearbyForStudio({ origin, events, studios, excludeStudioId: workshop.id, bookableStudioIds: bookableIds }),
    [origin, events, studios, workshop.id, bookableIds],
  );
  return { content, bookableIds };
}

/** Event page: studios within 10 km, else 30 km, those with a bookable class first. */
export function useNearbyStudiosForEvent(market: FleaMarket): {
  result: { radiusKm: number; items: NearbyResult<Workshop>[] } | null;
  bookableIds: ReadonlySet<string> | null;
} {
  const studios = useStudios();
  const origin = useMemo(() => ({ lat: market.lat, lng: market.lng }), [market.lat, market.lng]);
  const candidates = useMemo(() => nearbyStudioCandidates(origin, studios), [origin, studios]);
  const bookableIds = useBookableIds(candidates);

  const result = useMemo(
    () => resolveNearbyStudiosForEvent({ origin, studios, bookableStudioIds: bookableIds }),
    [origin, studios, bookableIds],
  );
  return { result, bookableIds };
}
