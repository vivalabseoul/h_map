'use client';
import React, { useMemo, useState } from 'react';
import { MapPinned } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useNearbyForStudio } from '@/hooks/useNearby';
import { buildStudioPageNearby } from '@/lib/nearbyView';
import type { Workshop } from '@/types';
import CourseView, { type CourseStopView } from './CourseView';

/**
 * Shown on the booking-complete screen: "your day around this studio" as a map.
 * Display only: it reads nearby places and never touches the booking itself. Renders nothing when there is nothing nearby.
 */
export default function BookingCourseSuggestion({ workshop }: { workshop: Workshop }) {
  const { t, locale } = useLanguage();
  const [open, setOpen] = useState(false);
  const { content, bookableIds } = useNearbyForStudio(workshop);
  const section = useMemo(() => buildStudioPageNearby(content, bookableIds, locale, t), [content, bookableIds, locale, t]);

  const origin = useMemo<CourseStopView>(
    () => ({
      id: workshop.id,
      kind: 'workshop',
      name: workshop.name[locale] || workshop.name.ko || workshop.name.en || '',
      lat: workshop.lat,
      lng: workshop.lng,
    }),
    [workshop.id, workshop.lat, workshop.lng, workshop.name, locale],
  );
  const stops = useMemo<CourseStopView[]>(
    () =>
      (section?.places ?? []).map((p) => ({
        id: p.id,
        kind: p.kind,
        name: p.name,
        lat: p.lat,
        lng: p.lng,
        linkUrl: p.linkUrl,
        note: p.courseNote,
      })),
    [section],
  );

  if (!section || stops.length === 0) return null;

  return (
    <div style={{ textAlign: 'left', margin: 'var(--space-4) 0', padding: 'var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md, 8px)', background: 'var(--color-bg-alt)' }}>
      <div style={{ fontWeight: 700, marginBottom: '4px' }}>{section.title}</div>
      <p style={{ margin: '0 0 8px', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{t('course.after_booking')}</p>
      {open ? (
        <CourseView origin={origin} stops={stops} />
      ) : (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <MapPinned size={16} /> {t('course.open_map')}
        </button>
      )}
    </div>
  );
}
