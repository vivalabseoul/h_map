import { describe, expect, it } from 'vitest';
import {
  AD_DISMISS_DAYS,
  adLiveState,
  formatCtr,
  kstDayEnd,
  kstDayStart,
  placeNearbyAd,
  showEmptySlotHint,
  toKstDay,
  AD_SLOTS,
  adEventKey,
  dismissAd,
  isAdDismissed,
  mapAdRow,
  resolveAd,
  safeAdHref,
  selectAds,
  shouldRenderSlot,
  slotsForAudience,
  type AdItem,
  type KeyValueStorage,
} from '../ads';

const ad = (id: string, extra: Partial<AdItem> = {}): AdItem => ({
  id,
  slotKey: 'studio_detail_bottom',
  audience: 'consumer',
  headline: { ko: `광고 ${id}` },
  body: {},
  advertiserName: `광고주 ${id}`,
  advertiserType: 'partner_business',
  linkUrl: 'https://example.com',
  ...extra,
});

const memoryStorage = (): KeyValueStorage & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
};

describe('slots', () => {
  it('pairs every slot with exactly one audience', () => {
    expect(slotsForAudience('consumer')).toEqual([
      'studio_detail_bottom',
      'event_detail_studios',
      'booking_complete',
      'course_page',
    ]);
    expect(slotsForAudience('workshop_owner')).toEqual(['owner_class_new', 'owner_bookings']);
  });

  it('keeps every slot at one ad (owner-side slots must stay small)', () => {
    for (const slot of Object.values(AD_SLOTS)) expect(slot.max).toBe(1);
  });
});

describe('selectAds', () => {
  it('renders nothing when there is no ad', () => {
    const selected = selectAds([], { slotKey: 'studio_detail_bottom', locale: 'ko' });
    expect(selected).toEqual([]);
    expect(shouldRenderSlot(selected)).toBe(false);
  });

  it('renders the first ad, never more than the slot allows', () => {
    const selected = selectAds([ad('a'), ad('b')], { slotKey: 'studio_detail_bottom', locale: 'ko', limit: 5 });
    expect(selected.map((a) => a.id)).toEqual(['a']);
    expect(shouldRenderSlot(selected)).toBe(true);
  });

  it('ignores ads meant for another slot or another audience', () => {
    const items = [
      ad('other-slot', { slotKey: 'event_detail_studios' }),
      ad('wrong-audience', { audience: 'workshop_owner' }),
      ad('ok'),
    ];
    expect(selectAds(items, { slotKey: 'studio_detail_bottom', locale: 'ko' }).map((a) => a.id)).toEqual(['ok']);
  });

  it('skips an ad whose studio is already listed organically in the same section', () => {
    const items = [
      ad('dup', { advertiserType: 'workshop', workshopId: 'studio-1', workshopName: { ko: '공방 1' } }),
      ad('other', { advertiserType: 'workshop', workshopId: 'studio-2', workshopName: { ko: '공방 2' } }),
    ];
    const selected = selectAds(items, { slotKey: 'studio_detail_bottom', locale: 'ko', excludeWorkshopIds: ['studio-1'] });
    expect(selected.map((a) => a.id)).toEqual(['other']);
  });

  it('skips dismissed ads and de-duplicates by id', () => {
    const selected = selectAds([ad('a'), ad('a'), ad('b')], {
      slotKey: 'studio_detail_bottom',
      locale: 'ko',
      limit: 1,
      isDismissed: (id) => id === 'a',
    });
    expect(selected.map((a) => a.id)).toEqual(['b']);
  });

  it('skips an ad that has nothing to show', () => {
    const empty = ad('empty', { headline: {}, body: {}, advertiserName: '   ' });
    expect(selectAds([empty], { slotKey: 'studio_detail_bottom', locale: 'ko' })).toEqual([]);
  });
});

describe('studio-owner slots', () => {
  const owner = (id: string) => ad(id, { slotKey: 'owner_class_new', audience: 'workshop_owner' });

  it('show only to instructors, managers and admins', () => {
    const options = { slotKey: 'owner_class_new' as const, locale: 'ko' as const };
    expect(selectAds([owner('a')], { ...options, role: 'instructor' }).length).toBe(1);
    expect(selectAds([owner('a')], { ...options, role: 'manager' }).length).toBe(1);
    expect(selectAds([owner('a')], { ...options, role: 'super_admin' }).length).toBe(1);
    expect(selectAds([owner('a')], { ...options, role: 'member' })).toEqual([]);
    expect(selectAds([owner('a')], { ...options, role: 'market_coordinator' })).toEqual([]);
    expect(selectAds([owner('a')], { ...options, role: null })).toEqual([]);
    expect(selectAds([owner('a')], options)).toEqual([]);
  });

  it('show a single ad', () => {
    const selected = selectAds([owner('a'), owner('b')], { slotKey: 'owner_class_new', locale: 'ko', role: 'instructor', limit: 3 });
    expect(selected.length).toBe(1);
  });
});

describe('dismissing', () => {
  const DAY = 86_400_000;

  it('hides an ad for 14 days, then lets it come back', () => {
    const storage = memoryStorage();
    const now = Date.UTC(2026, 11, 1);
    expect(isAdDismissed(storage, 'a', now)).toBe(false);

    dismissAd(storage, 'a', now);
    expect(AD_DISMISS_DAYS).toBe(14);
    expect(isAdDismissed(storage, 'a', now + 13 * DAY)).toBe(true);
    expect(isAdDismissed(storage, 'a', now + 15 * DAY)).toBe(false);
  });

  it('only hides the ad that was closed', () => {
    const storage = memoryStorage();
    dismissAd(storage, 'a', 1000);
    expect(isAdDismissed(storage, 'b', 1000)).toBe(false);
  });

  it('forgets expired entries when another ad is closed', () => {
    const storage = memoryStorage();
    dismissAd(storage, 'old', 0, 1);
    dismissAd(storage, 'new', 10 * DAY);
    const saved = JSON.parse(storage.data['afm_ad_dismissed']);
    expect(Object.keys(saved)).toEqual(['new']);
  });

  it('survives unusable storage and corrupt data', () => {
    expect(isAdDismissed(null, 'a')).toBe(false);
    expect(() => dismissAd(null, 'a')).not.toThrow();

    const broken = memoryStorage();
    broken.data['afm_ad_dismissed'] = '{not json';
    expect(isAdDismissed(broken, 'a')).toBe(false);

    const full: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => dismissAd(full, 'a')).not.toThrow();
  });
});

describe('resolveAd', () => {
  it('uses the visitor language and falls back to Korean', () => {
    const item = ad('a', { headline: { ko: '한국어 제목', en: 'English title' }, body: { ko: '본문' } });
    expect(resolveAd(item, 'en')?.title).toBe('English title');
    expect(resolveAd(item, 'ja')?.title).toBe('한국어 제목');
    expect(resolveAd(item, 'en')?.body).toBe('본문');
  });

  it('uses the studio’s own name, picture and page when the advertiser is a studio', () => {
    const item = ad('a', {
      advertiserType: 'workshop',
      headline: {},
      linkUrl: null,
      workshopId: 'w1',
      workshopSlug: 'lunant',
      workshopName: { ko: '루낭트 스튜디오' },
      workshopImage: 'https://img.example/a.jpg',
    });
    const resolved = resolveAd(item, 'ko');
    expect(resolved?.title).toBe('루낭트 스튜디오');
    expect(resolved?.imageUrl).toBe('https://img.example/a.jpg');
    expect(resolved?.href).toBe('/ko/workshops/lunant');
    expect(resolved?.external).toBe(false);
  });

  it('lets an ad without a destination show but not link', () => {
    expect(resolveAd(ad('a', { linkUrl: null }), 'ko')?.href).toBeNull();
  });
});

describe('safeAdHref', () => {
  it('accepts site paths and http(s) addresses only', () => {
    expect(safeAdHref('/ko/faq')).toEqual({ href: '/ko/faq', external: false });
    expect(safeAdHref('https://example.com/x')?.external).toBe(true);
    expect(safeAdHref('javascript:alert(1)')).toBeNull();
    expect(safeAdHref('data:text/html,hi')).toBeNull();
    expect(safeAdHref('//evil.example')).toBeNull();
    expect(safeAdHref('')).toBeNull();
    expect(safeAdHref(null)).toBeNull();
  });
});

describe('events and rows', () => {
  it('reports an ad once per type and page', () => {
    expect(adEventKey('a', 'impression', '/ko/x')).toBe(adEventKey('a', 'impression', '/ko/x'));
    expect(adEventKey('a', 'impression', '/ko/x')).not.toBe(adEventKey('a', 'click', '/ko/x'));
    expect(adEventKey('a', 'impression', '/ko/x')).not.toBe(adEventKey('a', 'impression', '/ko/y'));
  });

  it('maps a database row and tolerates missing text', () => {
    const item = mapAdRow({
      id: 'a',
      slot_key: 'booking_complete',
      target_audience: 'consumer',
      headline: null,
      body: null,
      image_url: null,
      link_url: null,
      advertiser_name: '제휴사',
      advertiser_type: 'partner_business',
      logo_url: null,
      workshop_id: null,
      workshop_slug: null,
      workshop_name: null,
      workshop_image: null,
    });
    expect(item.headline).toEqual({});
    expect(resolveAd(item, 'ko')?.title).toBe('제휴사');
  });
});

describe('placeNearbyAd', () => {
  const resolved = (type: AdItem['advertiserType']) => resolveAd(ad('a', { advertiserType: type, workshopId: type === 'workshop' ? 'w1' : null }), 'ko')!;

  it('gives the first cell of a studio list only to a studio advertiser', () => {
    expect(placeNearbyAd(resolved('workshop'), true)).toBe('top');
    expect(placeNearbyAd(resolved('partner_business'), true)).toBe('below');
    expect(placeNearbyAd(resolved('government'), true)).toBe('below');
    expect(placeNearbyAd(resolved('festival'), true)).toBe('below');
  });

  it('puts an ad in its own card when there is no studio list to join', () => {
    expect(placeNearbyAd(resolved('workshop'), false)).toBe('below');
  });

  it('places nothing when there is no ad', () => {
    expect(placeNearbyAd(undefined, true)).toBe('none');
    expect(placeNearbyAd(undefined, false)).toBe('none');
  });
});

describe('admin helpers', () => {
  const ads = { status: 'active', startsAt: '2026-12-01T00:00:00+09:00', endsAt: '2026-12-10T23:59:59+09:00' };

  it('tells running, scheduled, ended and paused ads apart', () => {
    expect(adLiveState(ads, 'active', Date.parse('2026-12-05T12:00:00+09:00'))).toBe('live');
    expect(adLiveState(ads, 'active', Date.parse('2026-11-30T12:00:00+09:00'))).toBe('scheduled');
    expect(adLiveState(ads, 'active', Date.parse('2026-12-11T00:00:00+09:00'))).toBe('ended');
    expect(adLiveState({ ...ads, status: 'paused' }, 'active', Date.parse('2026-12-05T12:00:00+09:00'))).toBe('paused');
  });

  it('treats an ad of a paused advertiser as paused', () => {
    expect(adLiveState(ads, 'paused', Date.parse('2026-12-05T12:00:00+09:00'))).toBe('paused');
  });

  it('converts between Korean calendar days and instants', () => {
    expect(kstDayStart('2026-12-01')).toBe('2026-12-01T00:00:00+09:00');
    expect(kstDayEnd('2026-12-10')).toBe('2026-12-10T23:59:59+09:00');
    expect(toKstDay('2026-12-01T00:00:00+09:00')).toBe('2026-12-01');
    expect(toKstDay('2026-11-30T15:30:00Z')).toBe('2026-12-01');
  });

  it('formats the click-through rate', () => {
    expect(formatCtr(200, 5)).toBe('2.5%');
    expect(formatCtr(0, 0)).toBe('-');
  });
});

describe('showEmptySlotHint', () => {
  it('shows the "ad space" marker to admins when a slot is empty', () => {
    expect(showEmptySlotHint([], 'super_admin')).toBe(true);
    expect(showEmptySlotHint([], 'manager')).toBe(true);
  });

  it('keeps empty slots invisible for everyone else', () => {
    expect(showEmptySlotHint([], 'member')).toBe(false);
    expect(showEmptySlotHint([], 'instructor')).toBe(false);
    expect(showEmptySlotHint([], 'market_coordinator')).toBe(false);
    expect(showEmptySlotHint([], null)).toBe(false);
    expect(showEmptySlotHint([], undefined)).toBe(false);
  });

  it('shows no marker when the slot has an ad, even to admins', () => {
    expect(showEmptySlotHint([{ id: 'a' }], 'super_admin')).toBe(false);
  });
});
