'use client';
import React from 'react';
import { useAds } from '@/hooks/useAds';
import AdSlot from './AdSlot';

/** One labelled ad on the booking-complete screen (display only). Renders nothing when there is none. */
export default function BookingCompleteAd({ region }: { region?: string | null }) {
  const ads = useAds('booking_complete', { region });
  return <AdSlot slotKey="booking_complete" ads={ads} variant="card" />;
}
