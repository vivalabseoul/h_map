'use client';
import React, { useMemo, useState } from 'react';
import Link from '@/components/LocalizedLink';
import { useLanguage } from '@/context/LanguageContext';
import { getFallbackImage } from '@/lib/imageUtils';
import { recordConnectionEvent } from '@/lib/connectionEvents';
import CourseView, { type CourseStopView } from './course/CourseView';
import styles from './DetailLayout.module.css';

export interface NearbyPlace {
  id: string;
  kind: 'workshop' | 'event';
  lat: number;
  lng: number;
  name: string;
  description: string;
  /** e.g. "📍 1.2km · 26.12.01" */
  subtitle: string;
  /** Short state shown in the course list, e.g. the event date or "Bookable" */
  courseNote?: string;
  imageUrl?: string;
  linkUrl: string;
  /** Kind of place ("Studio", "Festival") */
  badgeText: string;
  badgeBg: string;
  badgeColor: string;
  /** Extra state under the subtitle, e.g. "Bookable" / "Classes coming soon" */
  chip?: { text: string; bg: string; color: string };
}

interface NearbySectionProps {
  title: string;
  /** Small grey text next to the title, e.g. the search radius */
  note?: string;
  places: NearbyPlace[];
  /** The page's own place. With it the section offers a list / map switch and reports clicks. */
  origin?: CourseStopView;
  /** A labelled ad shown as the first cell of the list (only for a studio advertiser, see placeNearbyAd) */
  topAd?: React.ReactNode;
}

/** "Good places to explore together". Renders nothing when there is nothing to show, so no empty title is left behind. */
export default function NearbySection({ title, note, places, origin, topAd }: NearbySectionProps) {
  const { t, locale } = useLanguage();
  const [view, setView] = useState<'list' | 'map'>('list');

  const stops = useMemo<CourseStopView[]>(
    () =>
      places.map((p) => ({
        id: p.id,
        kind: p.kind,
        name: p.name,
        lat: p.lat,
        lng: p.lng,
        linkUrl: p.linkUrl,
        note: p.courseNote,
      })),
    [places],
  );

  if (places.length === 0 && !topAd) return null;

  const toggleButton = (value: 'list' | 'map', label: string) => (
    <button
      type="button"
      onClick={() => setView(value)}
      aria-pressed={view === value}
      style={{
        padding: '4px 12px',
        border: '1px solid var(--color-border)',
        background: view === value ? 'var(--color-text-primary, #222)' : 'var(--color-surface)',
        color: view === value ? '#fff' : 'var(--color-text-secondary)',
        fontSize: '0.8rem',
        fontWeight: 600,
        cursor: 'pointer',
        borderRadius: value === 'list' ? '999px 0 0 999px' : '0 999px 999px 0',
      }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ marginTop: 'var(--space-6)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <h3 className={styles.sectionTitle} style={{ margin: 0 }}>
          {title}{' '}
          {note && <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--color-text-muted)' }}>{note}</span>}
        </h3>
        {origin && (
          <div role="group" aria-label={t('course.title')} style={{ display: 'inline-flex' }}>
            {toggleButton('list', t('course.view_list'))}
            {toggleButton('map', t('course.view_map'))}
          </div>
        )}
      </div>

      <div style={{ marginTop: 'var(--space-3)' }}>
        {origin && view === 'map' ? (
          <CourseView origin={origin} stops={stops} />
        ) : (
          <div className={styles.nearbyGrid}>
            {topAd}
            {places.map((place) => (
              <Link
                href={place.linkUrl}
                key={place.id}
                className={styles.nearbyCard}
                onClick={() => {
                  if (!origin) return;
                  recordConnectionEvent({
                    type: 'nearby_click',
                    from: { kind: origin.kind, id: origin.id },
                    to: { kind: place.kind, id: place.id },
                    locale,
                  });
                }}
              >
                <div className={styles.nearbyImageArea}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      place.imageUrl && place.imageUrl !== 'null' && place.imageUrl !== 'undefined'
                        ? place.imageUrl
                        : getFallbackImage(place.name + ' ' + place.description)
                    }
                    alt={place.name}
                    className={styles.nearbyImage}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = getFallbackImage('default');
                    }}
                  />
                  <span className={styles.nearbyBadge} style={{ background: place.badgeBg, color: place.badgeColor }}>
                    {place.badgeText}
                  </span>
                </div>
                <div className={styles.nearbyContentArea}>
                  <h4 className={styles.nearbyTitle}>{place.name}</h4>
                  <div className={styles.nearbySubtitle}>{place.subtitle}</div>
                  {place.chip && (
                    <span
                      style={{
                        display: 'inline-block',
                        alignSelf: 'flex-start',
                        margin: '4px 0',
                        padding: '1px 8px',
                        borderRadius: '999px',
                        background: place.chip.bg,
                        color: place.chip.color,
                        fontSize: '0.7rem',
                        fontWeight: 700,
                      }}
                    >
                      {place.chip.text}
                    </span>
                  )}
                  <p className={styles.nearbyDescription}>{place.description}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
