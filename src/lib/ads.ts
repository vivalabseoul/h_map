// ==========================================
// Own ad slots (no external ad network).
//
//  - Slots are fixed places on the site, each meant for one audience:
//      consumer        → people looking for classes and festivals
//      workshop_owner  → instructors / managers in the studio dashboard
//  - The database decides what is live (get_active_ads); the pure functions here are a second guard and the
//    place where the display rules live (dismissed ads, duplicates with the organic list, what a slot renders).
//  - An ad never changes any ranking: it is shown in its own place, labelled, apart from organic results.
// ==========================================
import { supabase, isSupabaseConfigured } from './supabase';
import { postRpc } from './beacon';
import type { Locale, UserRole } from '@/types';

export type AdAudience = 'consumer' | 'workshop_owner';

export const AD_SLOTS = {
  studio_detail_bottom: { audience: 'consumer', max: 1 },
  event_detail_studios: { audience: 'consumer', max: 1 },
  booking_complete: { audience: 'consumer', max: 1 },
  course_page: { audience: 'consumer', max: 1 },
  owner_class_new: { audience: 'workshop_owner', max: 1 },
  owner_bookings: { audience: 'workshop_owner', max: 1 },
} as const satisfies Record<string, { audience: AdAudience; max: number }>;

export type AdSlotKey = keyof typeof AD_SLOTS;

export const AD_SLOT_KEYS = Object.keys(AD_SLOTS) as AdSlotKey[];

/** Slots an advertiser may pick for a given audience (the admin form and the database use the same pairing). */
export const slotsForAudience = (audience: AdAudience): AdSlotKey[] =>
  AD_SLOT_KEYS.filter((key) => AD_SLOTS[key].audience === audience);

/** Accounts that may see ads aimed at studio owners. */
export const OWNER_AD_ROLES: readonly UserRole[] = ['instructor', 'manager', 'super_admin'];

/** A closed owner-side ad stays hidden this long on that device. */
export const AD_DISMISS_DAYS = 14;

export type AdvertiserType = 'workshop' | 'partner_business' | 'government' | 'festival';

export interface AdItem {
  id: string;
  slotKey: string;
  audience: AdAudience;
  headline: Partial<Record<Locale, string>>;
  body: Partial<Record<Locale, string>>;
  imageUrl?: string | null;
  linkUrl?: string | null;
  advertiserName: string;
  advertiserType: AdvertiserType;
  logoUrl?: string | null;
  /** Set when the advertiser is a studio: its real page and data are used */
  workshopId?: string | null;
  workshopSlug?: string | null;
  workshopName?: Partial<Record<Locale, string>> | null;
  workshopImage?: string | null;
}

export interface ResolvedAd {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
  /** Where a click goes; null when the ad has no destination */
  href: string | null;
  external: boolean;
  workshopId?: string;
  advertiserName: string;
  advertiserType: AdvertiserType;
}

const localized = (map: Partial<Record<Locale, string>> | null | undefined, locale: Locale): string =>
  ((map && (map[locale] || map.ko || map.en)) || '').toString().trim();

/** Only a site path or an http(s) address is ever used as a destination. */
export function safeAdHref(link: string | null | undefined): { href: string; external: boolean } | null {
  const raw = (link || '').trim();
  if (!raw) return null;
  if (raw.startsWith('/') && !raw.startsWith('//')) return { href: raw, external: false };
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? { href: url.toString(), external: true } : null;
  } catch {
    return null;
  }
}

/** What the ad shows in the visitor's language, using the studio's own data when the advertiser is a studio. */
export function resolveAd(ad: AdItem, locale: Locale): ResolvedAd | null {
  const studioName = localized(ad.workshopName, locale);
  const title = localized(ad.headline, locale) || studioName || ad.advertiserName.trim();
  const body = localized(ad.body, locale);
  if (!title && !body) return null;

  const own = safeAdHref(ad.linkUrl);
  const studioHref =
    ad.advertiserType === 'workshop' && ad.workshopId ? { href: `/${locale}/workshops/${ad.workshopSlug || ad.workshopId}`, external: false } : null;
  const dest = own ?? studioHref;

  return {
    id: ad.id,
    title,
    body,
    imageUrl: ad.imageUrl || ad.workshopImage || ad.logoUrl || undefined,
    href: dest ? dest.href : null,
    external: dest ? dest.external : false,
    workshopId: ad.workshopId ?? undefined,
    advertiserName: ad.advertiserName,
    advertiserType: ad.advertiserType,
  };
}

export interface SelectAdsOptions {
  slotKey: AdSlotKey;
  locale: Locale;
  role?: UserRole | null;
  /** Studios already listed organically in the same section: their ads are skipped so nothing shows twice */
  excludeWorkshopIds?: readonly string[];
  isDismissed?: (adId: string) => boolean;
  /** Never more than the slot's own maximum */
  limit?: number;
}

/** The ads a slot shows, in the order given (the database already sorted them by priority). */
export function selectAds(items: AdItem[], options: SelectAdsOptions): ResolvedAd[] {
  const slot = AD_SLOTS[options.slotKey];
  const limit = Math.min(options.limit ?? slot.max, slot.max);
  const excluded = new Set(options.excludeWorkshopIds ?? []);
  const seen = new Set<string>();
  const result: ResolvedAd[] = [];

  // Ads for studio owners are never shown to anyone else, whatever the server returned
  if (slot.audience === 'workshop_owner' && !(options.role && OWNER_AD_ROLES.includes(options.role))) return [];

  for (const item of items) {
    if (result.length >= limit) break;
    if (item.slotKey !== options.slotKey || item.audience !== slot.audience) continue;
    if (seen.has(item.id)) continue;
    if (item.workshopId && excluded.has(item.workshopId)) continue;
    if (options.isDismissed?.(item.id)) continue;
    const resolved = resolveAd(item, options.locale);
    if (!resolved) continue;
    seen.add(item.id);
    result.push(resolved);
  }
  return result;
}

/**
 * Where an ad goes relative to a list of organic nearby studios:
 *  - 'top'   : the first cell of the list. Allowed only for an advertiser that is a studio and only up to one cell.
 *  - 'below' : its own labelled card after the section (any other advertiser, or no list to put it in).
 *  - 'none'  : there is no ad.
 */
export function placeNearbyAd(ad: ResolvedAd | undefined, hasStudioList: boolean): 'top' | 'below' | 'none' {
  if (!ad) return 'none';
  return hasStudioList && ad.advertiserType === 'workshop' ? 'top' : 'below';
}

/** Accounts that run the site: they see where an empty ad slot is. */
export const ADMIN_AD_ROLES: readonly UserRole[] = ['super_admin', 'manager'];

/**
 * An empty slot is invisible to visitors, but an admin sees a dashed "ad space" marker there,
 * so it is easy to tell where ads can go and which places are still empty.
 */
export function showEmptySlotHint(ads: readonly unknown[], role: UserRole | null | undefined): boolean {
  return ads.length === 0 && Boolean(role && ADMIN_AD_ROLES.includes(role));
}

/** A slot with nothing to show renders nothing at all: no box, no title. */
export const shouldRenderSlot = (ads: readonly unknown[]): boolean => ads.length > 0;

// ------------------------------------------------------------------ admin helpers
export const AD_SLOT_LABEL_KO: Record<AdSlotKey, string> = {
  studio_detail_bottom: '공방 상세 하단 (근처 목록 첫 칸 / 하단 카드)',
  event_detail_studios: '축제 상세 · 근처 공방 (첫 칸 / 하단 카드)',
  booking_complete: '예약 완료 화면',
  course_page: '코스 화면 (아직 표시되는 화면이 없어요)',
  owner_class_new: '클래스 등록 화면 (사장님용)',
  owner_bookings: '예약 관리 화면 (사장님용)',
};

export const ADVERTISER_TYPE_LABEL_KO: Record<AdvertiserType, string> = {
  workshop: '공방',
  partner_business: '제휴 업체',
  government: '정부·지자체',
  festival: '축제·행사',
};

export type AdLiveState = 'live' | 'scheduled' | 'ended' | 'paused';

/** What an admin sees for an ad: running now, waiting for its start date, over, or switched off. */
export function adLiveState(
  ad: { status: string; startsAt: string; endsAt: string },
  advertiserStatus: string,
  now: number = Date.now(),
): AdLiveState {
  if (ad.status !== 'active' || advertiserStatus !== 'active') return 'paused';
  if (now < Date.parse(ad.startsAt)) return 'scheduled';
  if (now >= Date.parse(ad.endsAt)) return 'ended';
  return 'live';
}

const KST_MS = 9 * 3_600_000;

/** First instant of a Korean calendar day (YYYY-MM-DD) as an ISO string. */
export const kstDayStart = (day: string): string => `${day}T00:00:00+09:00`;
/** Last second of a Korean calendar day. */
export const kstDayEnd = (day: string): string => `${day}T23:59:59+09:00`;
/** The Korean calendar day (YYYY-MM-DD) of an instant. */
export const toKstDay = (iso: string): string => new Date(Date.parse(iso) + KST_MS).toISOString().slice(0, 10);

/** Click-through rate as text, "-" when nothing has been shown yet. */
export const formatCtr = (impressions: number, clicks: number): string =>
  impressions > 0 ? `${((clicks / impressions) * 100).toFixed(1)}%` : '-';

// ------------------------------------------------------------------ dismissing (owner-side ads)
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const DISMISS_KEY = 'afm_ad_dismissed';

function readDismissMap(storage: KeyValueStorage | null): Record<string, number> {
  if (!storage) return {};
  try {
    const parsed = JSON.parse(storage.getItem(DISMISS_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function isAdDismissed(storage: KeyValueStorage | null, adId: string, now: number = Date.now()): boolean {
  const until = readDismissMap(storage)[adId];
  return typeof until === 'number' && until > now;
}

/** Hides the ad for `days` days and forgets entries that have already expired. */
export function dismissAd(storage: KeyValueStorage | null, adId: string, now: number = Date.now(), days: number = AD_DISMISS_DAYS): void {
  if (!storage) return;
  const map = readDismissMap(storage);
  for (const [id, until] of Object.entries(map)) {
    if (typeof until !== 'number' || until <= now) delete map[id];
  }
  map[adId] = now + days * 86_400_000;
  try {
    storage.setItem(DISMISS_KEY, JSON.stringify(map));
  } catch {
    // storage can be full or blocked; the ad simply comes back next time
  }
}

export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ loading
interface AdRow {
  id: string;
  slot_key: string;
  target_audience: AdAudience;
  headline: Partial<Record<Locale, string>> | null;
  body: Partial<Record<Locale, string>> | null;
  image_url: string | null;
  link_url: string | null;
  advertiser_name: string;
  advertiser_type: AdvertiserType;
  logo_url: string | null;
  workshop_id: string | null;
  workshop_slug: string | null;
  workshop_name: Partial<Record<Locale, string>> | null;
  workshop_image: string | null;
}

export const mapAdRow = (r: AdRow): AdItem => ({
  id: r.id,
  slotKey: r.slot_key,
  audience: r.target_audience,
  headline: r.headline ?? {},
  body: r.body ?? {},
  imageUrl: r.image_url,
  linkUrl: r.link_url,
  advertiserName: r.advertiser_name,
  advertiserType: r.advertiser_type,
  logoUrl: r.logo_url,
  workshopId: r.workshop_id,
  workshopSlug: r.workshop_slug,
  workshopName: r.workshop_name,
  workshopImage: r.workshop_image,
});

const cache = new Map<string, { at: number; items: AdItem[] }>();
const CACHE_MS = 60_000;

/** Live ads for a slot. Any failure (no ads table yet, network) simply means no ads. */
export async function getActiveAds(slotKey: AdSlotKey, region?: string | null): Promise<AdItem[]> {
  if (!supabase || !isSupabaseConfigured) return [];
  const key = `${slotKey}|${region ?? ''}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.items;

  const { data, error } = await supabase.rpc('get_active_ads', {
    p_slot: slotKey,
    p_region: region ?? null,
    p_limit: AD_SLOTS[slotKey].max,
  });
  if (error || !Array.isArray(data)) return [];

  const items = (data as AdRow[]).map(mapAdRow);
  cache.set(key, { at: Date.now(), items });
  return items;
}

// ------------------------------------------------------------------ impressions and clicks
export type AdEventType = 'impression' | 'click';

/** One report per visit: the same ad on the same page is not counted twice in a browser session. */
export const adEventKey = (adId: string, type: AdEventType, path: string): string => `ae:${type}:${adId}:${path}`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only the ad, the kind of event, the language and the page path (no query string) leave the browser. */
export function recordAdEvent(adId: string, type: AdEventType, locale: Locale): void {
  if (typeof window === 'undefined' || !isSupabaseConfigured || !UUID_RE.test(adId)) return;
  const path = window.location.pathname.slice(0, 200);

  try {
    const key = adEventKey(adId, type, path);
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, '1');
  } catch {
    // sessionStorage can be blocked; sending is still fine, it just cannot be de-duplicated
  }

  postRpc('record_ad_event', { p_ad_id: adId, p_type: type, p_locale: locale, p_path: path });
}
