// ==========================================
// Turns the "nearby" results into what the sections show (titles, notes, cards).
// Shared by the studio page, the event page and the booking-complete screen, so they always agree.
// ==========================================
import type { FleaMarket, Locale, Workshop } from '@/types';
import { NEARBY_EVENT_RADII_KM, NEARBY_STUDIO_RADII_KM, type NearbyContent, type NearbyResult } from './nearby';
import { formatDistance } from './distance';
import { formatEventDate } from './eventStatus';
import { PLACE_TYPE_COLORS } from './placeTypes';
import { ratingText } from './rating';
import type { NearbyPlace } from '@/components/NearbySection';

export type Translate = (key: string) => string;

export interface NearbySectionData {
  title: string;
  note: string;
  places: NearbyPlace[];
}

const withKm = (text: string, km: number) => text.replace('{km}', String(km));

const text = (value: Record<Locale, string> | undefined, locale: Locale) =>
  (value && (value[locale] || value.ko || value.en)) || '';

function eventPlace(m: FleaMarket, distanceKm: number, locale: Locale): NearbyPlace {
  const date = formatEventDate(m.date, locale);
  return {
    id: m.id,
    kind: 'event',
    lat: m.lat,
    lng: m.lng,
    name: text(m.name, locale),
    description: text(m.description, locale),
    subtitle: `📍 ${formatDistance(distanceKm)} · ${date}`,
    courseNote: date,
    imageUrl: m.posterUrl,
    linkUrl: `/${locale}/fleamarkets/${m.id}`,
    badgeText: locale === 'ko' ? '축제' : 'Festival',
    badgeBg: PLACE_TYPE_COLORS.event.bg,
    badgeColor: PLACE_TYPE_COLORS.event.fg,
  };
}

function studioPlace(
  w: Workshop,
  distanceKm: number,
  locale: Locale,
  t: Translate,
  bookableIds: ReadonlySet<string> | null | undefined,
  withRating: boolean,
): NearbyPlace {
  // The class lookup arrives a moment after the list: show no state until it is known
  const chip = bookableIds
    ? bookableIds.has(w.id)
      ? { text: t('nearby.bookable'), bg: '#dcfce7', color: '#15803d' }
      : { text: t('nearby.class_preparing'), bg: '#f3f4f6', color: '#4b5563' }
    : undefined;

  return {
    id: w.id,
    kind: 'workshop',
    lat: w.lat,
    lng: w.lng,
    name: text(w.name, locale),
    description: text(w.description, locale),
    subtitle: withRating && ratingText(w.rating, w.reviewCount) ? `📍 ${formatDistance(distanceKm)} · ${ratingText(w.rating, w.reviewCount)}` : `📍 ${formatDistance(distanceKm)}`,
    courseNote: chip?.text,
    imageUrl: w.images && w.images.length > 0 ? w.images[0] : undefined,
    linkUrl: `/${locale}/workshops/${w.slug || w.id}`,
    badgeText: locale === 'ko' ? '공방' : 'Studio',
    badgeBg: PLACE_TYPE_COLORS.workshop.bg,
    badgeColor: PLACE_TYPE_COLORS.workshop.fg,
    chip,
  };
}

/** Studio page / booking-complete screen: events 10 km, events 30 km, or nearby studios. Null hides the section. */
export function buildStudioPageNearby(
  nearby: NearbyContent<FleaMarket, Workshop>,
  bookableIds: ReadonlySet<string> | null,
  locale: Locale,
  t: Translate,
): NearbySectionData | null {
  if (nearby.kind === 'none') return null;
  const radiusNote = withKm(t('nearby.radius_note'), nearby.radiusKm);

  if (nearby.kind === 'events') {
    const isNear = nearby.radiusKm <= NEARBY_EVENT_RADII_KM[0];
    return {
      title: t(isNear ? 'nearby.title_events_near' : 'nearby.title_events_far'),
      note: isNear ? radiusNote : `${radiusNote} · ${withKm(t('nearby.far_hint'), nearby.radiusKm)}`,
      places: nearby.items.map(({ item, distanceKm }) => eventPlace(item, distanceKm, locale)),
    };
  }

  return {
    title: t('nearby.title_studios_for_studio'),
    note: `${radiusNote} · ${t('nearby.far_hint_studios')}`,
    places: nearby.items.map(({ item, distanceKm }) => studioPlace(item, distanceKm, locale, t, bookableIds, false)),
  };
}

/** Event page: studios within 10 km, else 30 km, those with a bookable class first. */
export function buildEventPageNearby(
  result: { radiusKm: number; items: NearbyResult<Workshop>[] } | null,
  bookableIds: ReadonlySet<string> | null,
  locale: Locale,
  t: Translate,
): NearbySectionData | null {
  if (!result) return null;
  const isNear = result.radiusKm <= NEARBY_STUDIO_RADII_KM[0];
  const radiusNote = withKm(t('nearby.radius_note'), result.radiusKm);
  return {
    title: t(isNear ? 'nearby.title_studios_for_event' : 'nearby.title_studios_for_event_far'),
    note: isNear ? radiusNote : `${radiusNote} · ${withKm(t('nearby.far_hint'), result.radiusKm)}`,
    places: result.items.map(({ item, distanceKm }) => studioPlace(item, distanceKm, locale, t, bookableIds, true)),
  };
}
