'use client';
import React from 'react';
import { useAds } from '@/hooks/useAds';
import type { AdSlotKey } from '@/lib/ads';
import AdSlot from './AdSlot';

/** One small, closable ad in the studio dashboard. Renders nothing when there is none. */
export default function OwnerAd({ slotKey }: { slotKey: Extract<AdSlotKey, 'owner_class_new' | 'owner_bookings'> }) {
  const ads = useAds(slotKey);
  return <AdSlot slotKey={slotKey} ads={ads} variant="owner" />;
}
