'use client';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import {
  AD_SLOTS,
  browserStorage,
  getActiveAds,
  isAdDismissed,
  selectAds,
  type AdItem,
  type AdSlotKey,
  type ResolvedAd,
} from '@/lib/ads';

/**
 * The ads a slot should show right now (already filtered and limited), or an empty list.
 * No ad, a failed request or a missing ads table all simply mean "nothing to show".
 */
export function useAds(
  slotKey: AdSlotKey,
  options: { region?: string | null; excludeWorkshopIds?: readonly string[] } = {},
): ResolvedAd[] {
  const { locale } = useLanguage();
  const { userRole } = useAuth();
  const [items, setItems] = useState<AdItem[]>([]);
  const region = options.region ?? null;

  useEffect(() => {
    // Ads aimed at studio owners are only requested for accounts that may see them
    if (AD_SLOTS[slotKey].audience === 'workshop_owner' && !userRole) return;
    let cancelled = false;
    getActiveAds(slotKey, region).then((list) => {
      if (!cancelled) setItems(list);
    });
    return () => { cancelled = true; };
  }, [slotKey, region, userRole]);

  const excludeKey = (options.excludeWorkshopIds ?? []).join(',');
  return useMemo(
    () =>
      selectAds(items, {
        slotKey,
        locale,
        role: userRole,
        excludeWorkshopIds: excludeKey ? excludeKey.split(',') : [],
        isDismissed:
          AD_SLOTS[slotKey].audience === 'workshop_owner' ? (id) => isAdDismissed(browserStorage(), id) : undefined,
      }),
    [items, slotKey, locale, userRole, excludeKey],
  );
}
